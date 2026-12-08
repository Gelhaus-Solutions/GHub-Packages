/**
 * Server key statements (SPEC section 9): GMint's root, at a ceremony, signs the complete set of
 * response keys, so a client or a witness follows a rotation without a release of its own. It
 * pins that root already, so a statement needs no new pin, and a response key cannot endorse a
 * successor.
 *
 * A statement is a compact JWS with `alg` `ES384`, parsed here: the messages' JWS stays EdDSA only.
 */

import { X509Certificate, verify, type KeyObject } from "node:crypto";
import { b64uDecode, b64uEncode, sha256, utf8Decode, utf8Encode } from "./encoding";
import { hasExactKeys, isObject, parseStrictJson, type JsonValue } from "./json";
import { MAX_JWS_BYTES } from "./jws";

/** Where a client reads the statement, on the listener it sends its requests to. */
export const SERVER_KEYS_PATH = "/v1/server-keys";
export const SERVER_KEYS_TYP = "gmint-keys+jws";
export const SERVER_KEYS_CONTENT_TYPE = "application/gmint-keys+jws";
/** The most response keys one statement names. */
export const MAX_SERVER_KEYS = 4;

const PAYLOAD_TYP = "gmint-keys";
const KID = /^gmint-resp-[1-9][0-9]{0,5}$/;
const INSTANCE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,62}$/;
/** b64url of a SHA-256. */
const ROOT_ID = /^[A-Za-z0-9_-]{43}$/;
/** An ES384 signature: r and s, 48 bytes each (RFC 7518 section 3.4). */
const SIGNATURE_BYTES = 96;

export interface StatementRoot {
  /** b64url SHA-256 of the root certificate's SubjectPublicKeyInfo. */
  id: string;
  key: KeyObject;
}

export interface ServerKeyStatement {
  instance: string;
  /** Rises with every statement. */
  seq: number;
  /** When it was signed, in seconds. A statement does not expire. */
  iat: number;
  /** Response key id to raw Ed25519 public key. The complete set: a key left out is retired. */
  keys: Record<string, Uint8Array>;
}

export type KeyStatementReason =
  | "statement_malformed"
  | "statement_unknown_root"
  | "statement_bad_signature"
  | "statement_wrong_instance"
  | "statement_stale";

export type KeyStatementVerdict =
  { ok: true; value: ServerKeyStatement } | { ok: false; reason: KeyStatementReason };

/**
 * The roots a CA bundle can verify statements with: its self-signed P-384 CA certificates. Anything
 * else in the bundle is skipped, so the result may be empty.
 */
export function statementRoots(caPem: string | Uint8Array): StatementRoot[] {
  const text = typeof caPem === "string" ? caPem : Buffer.from(caPem).toString("utf8");
  const blocks = text.match(/-----BEGIN CERTIFICATE-----[^-]+-----END CERTIFICATE-----/g) ?? [];
  const roots: StatementRoot[] = [];
  for (const block of blocks) {
    try {
      const cert = new X509Certificate(block);
      const key = cert.publicKey;
      if (key.asymmetricKeyType !== "ec" || key.asymmetricKeyDetails?.namedCurve !== "secp384r1")
        continue;
      if (!cert.ca || !cert.verify(key)) continue;
      const spki = key.export({ type: "spki", format: "der" });
      roots.push({ id: b64uEncode(sha256(spki)), key });
    } catch {
      // Not a certificate: no root.
    }
  }
  return roots;
}

function valid(s: ServerKeyStatement): boolean {
  const kids = Object.keys(s.keys);
  return (
    INSTANCE.test(s.instance) &&
    Number.isSafeInteger(s.seq) &&
    s.seq >= 1 &&
    Number.isSafeInteger(s.iat) &&
    s.iat >= 0 &&
    kids.length >= 1 &&
    kids.length <= MAX_SERVER_KEYS &&
    kids.every((kid) => KID.test(kid) && s.keys[kid]!.length === 32)
  );
}

/**
 * For the signer: the bytes the root signs, with a fixed member order and the keys by version.
 * Throws on a statement no reader would take.
 */
export function keyStatementSigningInput(rootId: string, s: ServerKeyStatement): Uint8Array {
  if (!ROOT_ID.test(rootId) || !valid(s)) throw new TypeError("not a server key statement");
  const version = (kid: string) => Number(kid.slice("gmint-resp-".length));
  const keys: Record<string, string> = {};
  for (const kid of Object.keys(s.keys).sort((a, b) => version(a) - version(b)))
    keys[kid] = b64uEncode(s.keys[kid]!);
  const header = JSON.stringify({ alg: "ES384", typ: SERVER_KEYS_TYP, kid: rootId });
  const payload = JSON.stringify({
    v: 1,
    typ: PAYLOAD_TYP,
    instance: s.instance,
    seq: s.seq,
    iat: s.iat,
    keys,
  });
  return utf8Encode(`${b64uEncode(utf8Encode(header))}.${b64uEncode(utf8Encode(payload))}`);
}

/**
 * For the signer: the statement from its signing input and the root's raw r||s signature (PKCS#11
 * and OpenSSL return DER, which the signer converts first).
 */
export function assembleKeyStatement(signingInput: Uint8Array, rawSignature: Uint8Array): string {
  if (rawSignature.length !== SIGNATURE_BYTES)
    throw new TypeError("an ES384 signature is 96 bytes, r and s");
  return `${Buffer.from(signingInput).toString("ascii")}.${b64uEncode(rawSignature)}`;
}

function json(text: string): JsonValue | undefined {
  const bytes = b64uDecode(text);
  const decoded = bytes && utf8Decode(bytes);
  return typeof decoded === "string" ? parseStrictJson(decoded) : undefined;
}

function payloadOf(value: JsonValue | undefined): ServerKeyStatement | null {
  if (
    !isObject(value) ||
    !hasExactKeys(value, ["v", "typ", "instance", "seq", "iat", "keys"]) ||
    value.v !== 1 ||
    value.typ !== PAYLOAD_TYP ||
    typeof value.instance !== "string" ||
    typeof value.seq !== "number" ||
    typeof value.iat !== "number" ||
    !isObject(value.keys)
  )
    return null;
  const keys: Record<string, Uint8Array> = {};
  for (const [kid, encoded] of Object.entries(value.keys)) {
    const key = typeof encoded === "string" ? b64uDecode(encoded) : null;
    if (!key) return null;
    keys[kid] = key;
  }
  const statement = { instance: value.instance, seq: value.seq, iat: value.iat, keys };
  return valid(statement) ? statement : null;
}

/**
 * Checks a statement: its shape, that one of `roots` signed it, then (only after the signature) its
 * payload, that it is for `instance`, and, given `after`, that its `seq` is above it. Pass the
 * `seq` of the statement you hold as `after`, so an older one is never adopted again.
 */
export function verifyKeyStatement(
  jws: string,
  ctx: { roots: readonly StatementRoot[]; instance: string; after?: number },
): KeyStatementVerdict {
  const no = (reason: KeyStatementReason): KeyStatementVerdict => ({ ok: false, reason });
  if (jws.length > MAX_JWS_BYTES) return no("statement_malformed");
  const parts = jws.split(".");
  if (parts.length !== 3) return no("statement_malformed");
  const [h, p, s] = parts as [string, string, string];
  const header = json(h);
  if (
    !isObject(header) ||
    !hasExactKeys(header, ["alg", "typ", "kid"]) ||
    header.alg !== "ES384" ||
    header.typ !== SERVER_KEYS_TYP ||
    typeof header.kid !== "string"
  )
    return no("statement_malformed");
  const signature = b64uDecode(s);
  if (!signature || signature.length !== SIGNATURE_BYTES) return no("statement_malformed");
  const root = ctx.roots.find((r) => r.id === header.kid);
  if (!root) return no("statement_unknown_root");
  let signed: boolean;
  try {
    signed = verify(
      "sha384",
      utf8Encode(`${h}.${p}`),
      { key: root.key, dsaEncoding: "ieee-p1363" },
      signature,
    );
  } catch {
    signed = false;
  }
  if (!signed) return no("statement_bad_signature");
  const statement = payloadOf(json(p));
  if (!statement) return no("statement_malformed");
  if (statement.instance !== ctx.instance) return no("statement_wrong_instance");
  if (ctx.after !== undefined && statement.seq <= ctx.after) return no("statement_stale");
  return { ok: true, value: statement };
}
