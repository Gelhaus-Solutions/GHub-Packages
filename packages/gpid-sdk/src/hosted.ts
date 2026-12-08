/**
 * GPlatform Identity's hosted sign-in, as a native application's server meets it.
 *
 * The person signs in on GPlatform Identity's own pages, where passkeys work, and
 * the browser comes back to your registered address carrying a one-time code.
 * Your server exchanges it, with your secret and the PKCE verifier, for the
 * same session token your own sign-in form gets.
 */

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/** The browser door. A literal, which the service checks against its routes. */
export const HOSTED_AUTHORIZE_PATH = "/api/v1/apps/handoff/authorize";

/**
 * Where to send the browser, and the two values to keep against it until it
 * comes back: in a cookie that is `HttpOnly`, `Secure` and `SameSite=Lax`, or
 * in your server's own session. Never in the page.
 */
export interface HostedSignInStart {
  url: string;
  /** Compare with the `state` the browser brings back, with `verifyState`, before anything else. */
  state: string;
  /** Sent to `completeHostedSignIn`, never to the browser. */
  codeVerifier: string;
}

export interface HostedSignInInput {
  /** The `code` the browser brought back. */
  code: string;
  /** The address `startHostedSignIn` was given, exactly. */
  returnTo: string;
  codeVerifier: string;
  /**
   * The `maxAgeSeconds` the sign-in was started with. The address passed
   * through the browser, which could have dropped it; the service refuses a
   * sign-in older than this.
   */
  maxAgeSeconds?: number;
}

/** A session of your own, and how the person signed in. */
export interface HostedSession {
  token: string;
  expiresAt: string;
  /** Pairwise. The identifier to store. */
  subject: string;
  /** When the person last proved who they are, which may be before this sign-in. */
  authAt: string;
  /** As an id token's `amr`: `pwd`, `otp`, `passkey`, `provider`, `company`, `mfa`... */
  methods: string[];
}

/** A fresh verifier and state, and the address carrying the verifier's S256 digest. */
export function hostedSignIn(
  baseUrl: string,
  appSlug: string,
  returnTo: string,
  maxAgeSeconds?: number,
): HostedSignInStart {
  const codeVerifier = randomBytes(32).toString("base64url");
  const state = randomBytes(24).toString("base64url");
  const url = new URL(`${baseUrl}${HOSTED_AUTHORIZE_PATH}`);
  url.searchParams.set("app", appSlug);
  url.searchParams.set("return_to", returnTo);
  url.searchParams.set("state", state);
  url.searchParams.set(
    "code_challenge",
    createHash("sha256").update(codeVerifier, "utf8").digest("base64url"),
  );
  url.searchParams.set("code_challenge_method", "S256");
  if (maxAgeSeconds !== undefined) url.searchParams.set("max_age", String(maxAgeSeconds));
  return { url: url.toString(), state, codeVerifier };
}

/**
 * Whether the `state` the browser brought back is the one kept for it, compared
 * in constant time. A missing or repeated parameter is never a match.
 */
export function verifyState(expected: string | null | undefined, actual: unknown): boolean {
  if (typeof expected !== "string" || expected === "" || typeof actual !== "string") return false;
  const digest = (value: string): Buffer => createHash("sha256").update(value, "utf8").digest();
  return timingSafeEqual(digest(expected), digest(actual));
}
