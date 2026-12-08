/**
 * The revocation nudge, signed on one side and checked on the other.
 *
 * Both halves are here, in the package an application installs, because a
 * signature the other side cannot check is decoration and two implementations
 * of one wire format are two things that disagree later. GPlatform Identity's own
 * API imports `signNudge` from this package rather than keeping a copy.
 *
 * **The key is the digest of the application secret**, not the secret. The
 * service stores only that digest, which is the whole point of hashing it, and
 * an application can derive the same value from the secret it already holds. So
 * both ends have a shared key and neither had to be given a second one to
 * remember, rotate and lose.
 *
 * **A nudge is never the guarantee, and this changes nothing about that.** Every
 * application revalidates on an interval and a nudge that is dropped costs
 * seconds rather than correctness. The signature exists because the endpoint is
 * reachable from anywhere: without it, anybody who learned the URL could make an
 * application drop its cache for a person, repeatedly, for as long as they
 * liked. That is a nuisance rather than an escalation, and it is a nuisance
 * worth four lines of HMAC.
 */

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const NUDGE_SIGNATURE_HEADER = "x-gpsso-signature";
export const NUDGE_TIMESTAMP_HEADER = "x-gpsso-timestamp";
export const NUDGE_NONCE_HEADER = "x-gpsso-nonce";
/** Versioned, so the format can change without every receiver guessing. */
export const NUDGE_SIGNATURE_VERSION = "v1";
/** Five minutes either way, which is generous for clocks and tight for replay. */
export const NUDGE_TIMESTAMP_TOLERANCE_SECONDS = 300;

/** What the payload says. The subject and nothing else about the person. */
export interface NudgePayload {
  /** Pairwise, and the only identifier this application knows them by. */
  subject: string;
  /**
   * `session` or `identity`: what ended, so a receiver can be as narrow as it
   * likes. Or `profile`: nothing ended, the person's name or address moved,
   * and the receiver should pull `profileChanges()` now rather than on its
   * schedule. Or `membership`: somebody moved in a scope linked to the
   * receiver, which should pull `membershipChanges()` now. A string rather than
   * a union, so a scope added later reaches an
   * older receiver as something it drops conservatively rather than refuses.
   */
  scope: string;
}

export interface NudgeSignature {
  timestamp: number;
  nonce: string;
  /** `v1=<hex>`, the value of the signature header. */
  signature: string;
}

/**
 * The exact bytes both sides sign.
 *
 * Written out as one function so there is nowhere for the two ends to differ.
 * Newline separated rather than concatenated, so a subject containing the
 * separator cannot be made to look like a different message.
 */
export function nudgeSigningBase(input: {
  timestamp: number;
  nonce: string;
  body: string;
}): string {
  return `${NUDGE_SIGNATURE_VERSION}\n${String(input.timestamp)}\n${input.nonce}\n${input.body}`;
}

/** The shared key: the digest of the application secret, which both ends have. */
export function nudgeKey(appSecret: string): string {
  return createHash("sha256").update(appSecret, "utf8").digest("hex");
}

/**
 * Sign one attempt.
 *
 * A fresh nonce per attempt rather than per nudge, so a retry of the same nudge
 * is a distinguishable request. A receiver that remembers nonces can then
 * refuse a replay without also refusing our own honest retry.
 */
export function signNudge(input: {
  body: string;
  /** The application secret. The key is derived from it here. */
  appSecret: string;
  /** Unix seconds. Injected so a test can pin it. */
  timestamp: number;
  /** Injected only by tests; otherwise sixteen fresh bytes. */
  nonce?: string;
}): NudgeSignature {
  return signNudgeWithKey({ ...input, key: nudgeKey(input.appSecret) });
}

/**
 * The same, for the side that has the key and not the secret.
 *
 * GPlatform Identity stores only the digest of an application secret, which is the
 * point of hashing it, so it cannot call `signNudge` at all: it has no secret to
 * pass. That is not an awkwardness to work around, it is the reason the key is
 * the digest in the first place. The service signs with the column it kept and
 * the application derives the same value from the secret it already holds, and
 * neither end was handed a second credential to remember.
 */
export function signNudgeWithKey(input: {
  body: string;
  /** The digest of the application secret, which is what the service stores. */
  key: string;
  timestamp: number;
  nonce?: string;
}): NudgeSignature {
  const nonce = input.nonce ?? randomBytes(16).toString("hex");
  const base = nudgeSigningBase({ timestamp: input.timestamp, nonce, body: input.body });
  const mac = createHmac("sha256", input.key).update(base, "utf8").digest("hex");
  return { timestamp: input.timestamp, nonce, signature: `${NUDGE_SIGNATURE_VERSION}=${mac}` };
}

export type NudgeRejection = "malformed" | "unknown_version" | "signature_invalid" | "stale";

export type NudgeVerification =
  | { ok: true; payload: NudgePayload; timestamp: number; nonce: string }
  | { ok: false; rejection: NudgeRejection; message: string };

/**
 * Check one delivery, exactly as a receiver should.
 *
 * The order matters: the signature first, so nothing downstream reasons about
 * fields an attacker chose, and the timestamp second, because it is the only
 * check that passes for a genuine delivery today and fails for the same bytes
 * tomorrow.
 *
 * `secrets` takes more than one on purpose. A rotation leaves the service
 * signing with the new secret while an application is still deployed with the
 * old one, and refusing that window would make every rotation an outage on the
 * one path that exists to make a lockdown fast.
 *
 * Freshness is necessary and not sufficient: a delivery replayed inside the
 * window still verifies here, which is why the nonce comes back rather than
 * merely being checked. A receiver that cares remembers nonces for the length
 * of the window. This function holds no state and should not start.
 */
export function verifyNudge(input: {
  body: string;
  secrets: string | string[];
  signature: string | undefined;
  timestamp: string | number | undefined;
  nonce: string | undefined;
  /** Unix seconds. Injected so a test can pin it. */
  now?: number;
  toleranceSeconds?: number;
}): NudgeVerification {
  const { signature, nonce } = input;
  if (signature === undefined || nonce === undefined || input.timestamp === undefined) {
    return { ok: false, rejection: "malformed", message: "the signature headers are not all here" };
  }

  const timestamp = typeof input.timestamp === "number" ? input.timestamp : Number(input.timestamp);
  if (!Number.isFinite(timestamp)) {
    return { ok: false, rejection: "malformed", message: "that timestamp is not a number" };
  }

  const [version, mac] = signature.split("=");
  if (version !== NUDGE_SIGNATURE_VERSION || mac === undefined || mac === "") {
    return {
      ok: false,
      rejection: "unknown_version",
      message: `this receiver understands ${NUDGE_SIGNATURE_VERSION} signatures`,
    };
  }

  const base = nudgeSigningBase({ timestamp, nonce, body: input.body });
  const candidates = Array.isArray(input.secrets) ? input.secrets : [input.secrets];
  const matched = candidates.some((secret) => {
    const expected = createHmac("sha256", nudgeKey(secret)).update(base, "utf8").digest("hex");
    return equalsConstantTime(expected, mac);
  });
  if (!matched) {
    return { ok: false, rejection: "signature_invalid", message: "that signature does not check" };
  }

  const now = input.now ?? Math.floor(Date.now() / 1000);
  const tolerance = input.toleranceSeconds ?? NUDGE_TIMESTAMP_TOLERANCE_SECONDS;
  if (Math.abs(now - timestamp) > tolerance) {
    return { ok: false, rejection: "stale", message: "that delivery is outside the time window" };
  }

  let payload: NudgePayload;
  try {
    const parsed: unknown = JSON.parse(input.body);
    if (typeof parsed !== "object" || parsed === null) throw new Error("not an object");
    const record = parsed as Record<string, unknown>;
    if (typeof record["subject"] !== "string" || typeof record["scope"] !== "string") {
      throw new Error("missing fields");
    }
    payload = { subject: record["subject"], scope: record["scope"] };
  } catch {
    // Reached only for a body that was signed with our own key and is still not
    // a nudge, which means the service sent something this version does not
    // understand rather than anything hostile.
    return { ok: false, rejection: "malformed", message: "that body is not a nudge" };
  }

  return { ok: true, payload, timestamp, nonce };
}

function equalsConstantTime(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}
