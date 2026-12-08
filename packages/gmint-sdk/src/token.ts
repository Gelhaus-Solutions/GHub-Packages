/**
 * The token a caller gets. It never prints itself: `String()`, `JSON.stringify()` and
 * `util.inspect` all show a redacted form, so a token cannot leak into a log by accident
 * (GAdvisory's S43). The secret is read with `reveal()`, and `revoke()` or `await using`
 * revokes it on GitHub as soon as the caller is done.
 */

import { inspect } from "node:util";
import type { GithubScope } from "@ghub/gmint-protocol";
import { GmintError } from "./errors";

export type Revoker = (secret: string) => Promise<void>;

const REDACTED = "[GmintToken redacted]";

/**
 * Revokes an installation token on GitHub with the token itself (`DELETE /installation/token`), for
 * a process that holds only the string, such as a job's post step. Resolves once GitHub no longer
 * takes it (204, or 401 for one already revoked or expired) and rejects otherwise.
 */
export async function revokeToken(secret: string, api = "https://api.github.com"): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${api}/installation/token`, {
      method: "DELETE",
      headers: {
        authorization: `token ${secret}`,
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
        "user-agent": "gmint-sdk",
      },
      redirect: "error",
      signal: AbortSignal.timeout(5_000),
    });
  } catch {
    // Without the cause: a header the platform refuses is quoted in it, token and all.
    throw new GmintError("transport", "GitHub was not reached to revoke the token");
  }
  if (res.status !== 204 && res.status !== 401)
    throw new GmintError("provider_error", `GitHub did not revoke the token: HTTP ${res.status}`);
}

export class GmintToken {
  readonly #secret: string;
  readonly #revoker: Revoker;
  #revoked = false;

  constructor(
    secret: string,
    readonly expiresAt: Date,
    readonly scope: GithubScope,
    /** SHA-256 of the token, b64url: what GitHub's audit log calls hashed_token. */
    readonly hashed: string,
    revoker: Revoker,
  ) {
    this.#secret = secret;
    this.#revoker = revoker;
  }

  /** The secret itself. Pass it straight to the call that needs it; never store or log it. */
  reveal(): string {
    if (this.#revoked) throw new Error("gmint: token was revoked");
    return this.#secret;
  }

  get revoked(): boolean {
    return this.#revoked;
  }

  /** Revokes the token on GitHub. Best effort, bounded in time, never throws. */
  async revoke(): Promise<void> {
    if (this.#revoked) return;
    this.#revoked = true;
    try {
      await this.#revoker(this.#secret);
    } catch {
      // The token expires within the hour regardless; a failed revocation must not break the caller.
    }
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.revoke();
  }

  toString(): string {
    return REDACTED;
  }

  toJSON(): string {
    return REDACTED;
  }

  [inspect.custom](): string {
    return REDACTED;
  }
}
