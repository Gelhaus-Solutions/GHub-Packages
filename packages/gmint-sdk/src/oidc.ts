/**
 * The client for a GitHub Actions job, which has no client key: it proves who it is with the OIDC
 * token GitHub gives the job, on GMint's OIDC listener. One `getToken` call:
 *
 * 1. makes an X25519 key for the answer and asks GitHub for the job's OIDC token with the key's
 *    hash in the audience, so nobody between the job and GMint can swap the key;
 * 2. opens a TLS 1.3 connection, trusting only the GMint root CA;
 * 3. sends the OIDC token, the key and what is asked for;
 * 4. verifies the answer as `GmintClient` does: signed by a server key in force (the root's
 *    statement, fetched before the first attempt, or else the pins), bound to the bytes sent and to
 *    this connection, fresh, sealed to the key, no wider than asked.
 *
 * GMint takes an OIDC token once, so every attempt has its own key and its own token.
 */

import { connect, type TLSSocket } from "node:tls";
import {
  SERVER_KEYS_CONTENT_TYPE,
  SERVER_KEYS_PATH,
  b64uEncode,
  channelBinding,
  generateX25519,
  sha256,
  utf8Encode,
  verifyResponse,
  type BuiltRequest,
  type MintRequest,
} from "@ghub/gmint-protocol";
import { mintRequest, type TokenRequest } from "./client";
import { GmintError, asGmintError, unsignedRefusal } from "./errors";
import { getOnSocket, postOnSocket } from "./http";
import { ServerKeyPins, parsePins } from "./server-keys";
import { GmintToken, revokeToken } from "./token";

const OIDC_PATH = "/v1/oidc/token";
/** Stands where a client's key id would in the seal of the answer. */
const OIDC_CLIENT_KID = "github-oidc";
/** What the listener reads of a request. */
const MAX_REQUEST_BYTES = 16 * 1024;

export interface GmintOidcClientOptions {
  /** GMint's OIDC listener, e.g. `https://mint.example.org:8447`. */
  url: string;
  /** Dial this address instead of the URL's host. TLS still checks the URL's name. */
  connectTo?: { host: string; port: number };
  /** GMint's instance name. */
  instance: string;
  /** The GMint root CA, as PEM text. */
  ca: string | Buffer;
  /** GMint's response keys: kid to b64url raw Ed25519 public key. */
  serverKeys: Record<string, string>;
  /**
   * The job's OIDC token for an audience. Default {@link githubActionsIdToken}; wrap it to mask the
   * token in the job's log.
   */
  idToken?: (audience: string) => Promise<string>;
  timeoutMs?: number;
  /** Attempts for retryable failures, including the first. Default 3. */
  attempts?: number;
  /** GitHub's API, for revocation. Tests point it elsewhere. */
  githubApi?: string;
}

/**
 * The OIDC token GitHub gives this job, for `audience`. The runner offers it only to a job with
 * `permissions: id-token: write`.
 */
export async function githubActionsIdToken(
  audience: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<string> {
  const url = env.ACTIONS_ID_TOKEN_REQUEST_URL;
  const bearer = env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!url || !bearer)
    throw new GmintError(
      "bad_request",
      "no OIDC token for this job: give it `permissions: id-token: write`",
    );
  if (!URL.canParse(url) || new URL(url).protocol !== "https:")
    throw new GmintError("bad_request", "the OIDC token URL is not https");
  const target = new URL(url);
  target.searchParams.set("audience", audience);
  // No error carries what was sent or answered: either could hold a credential.
  let res: Response;
  try {
    res = await fetch(target, {
      headers: { authorization: `bearer ${bearer}`, accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new GmintError("transport", "GitHub was not reached for the OIDC token");
  }
  if (!res.ok)
    throw new GmintError(
      res.status >= 500 || res.status === 429 ? "transport" : "denied",
      `GitHub refused the OIDC token: HTTP ${res.status}`,
    );
  const value = ((await res.json().catch(() => null)) as { value?: unknown } | null)?.value;
  if (typeof value !== "string" || value === "")
    throw new GmintError("transport", "GitHub answered without an OIDC token");
  return value;
}

export class GmintOidcClient {
  private readonly host: string;
  private readonly port: number;
  private readonly serverKeys: ServerKeyPins;

  constructor(private readonly o: GmintOidcClientOptions) {
    const url = new URL(o.url);
    if (url.protocol !== "https:") throw new GmintError("bad_request", "url must be https");
    this.host = url.hostname;
    this.port = Number(url.port || 443);
    // Without a certificate here, an empty `ca` would fall back to the public roots.
    if (!String(o.ca).includes("-----BEGIN CERTIFICATE-----"))
      throw new GmintError("bad_request", "ca must be the GMint root certificate, as PEM");
    this.serverKeys = new ServerKeyPins({
      configured: parsePins(o.serverKeys),
      ca: Buffer.from(o.ca),
      instance: o.instance,
      fetch: () => this.fetchServerKeys(),
    });
  }

  /**
   * A token for exactly `req`, for this job. There is no approval to wait for: a rule either allows
   * the job or GMint refuses it.
   */
  async getToken(req: TokenRequest): Promise<GmintToken> {
    const request = mintRequest(req);
    await this.serverKeys.ready();
    const attempts = this.o.attempts ?? 3;
    for (let i = 0; ; i++) {
      try {
        return await this.once(request);
      } catch (e) {
        const err = asGmintError(e);
        if (!err.retryable || i >= attempts - 1) throw err;
        await new Promise((resolve) => setTimeout(resolve, 200 * 2 ** i + Math.random() * 200));
      }
    }
  }

  private async once(request: MintRequest): Promise<GmintToken> {
    const key = generateX25519();
    const enc = b64uEncode(key.publicRaw);
    // Before the connection is opened: GitHub's time to answer is not GMint's.
    const token = await (this.o.idToken ?? githubActionsIdToken)(
      `gmint:${this.o.instance}:${b64uEncode(sha256(key.publicRaw))}`,
    );
    const body = JSON.stringify({ v: 1, token, enc, req: request });
    if (utf8Encode(body).length > MAX_REQUEST_BYTES)
      throw new GmintError("bad_request", "the request is over 16 KiB");

    const socket = await this.connect();
    const cb = channelBinding(socket);
    if (!cb) {
      socket.destroy();
      throw new GmintError("untrusted", "not a TLS 1.3 connection");
    }
    const res = await postOnSocket(
      socket,
      this.host,
      OIDC_PATH,
      "application/json",
      body,
      this.o.timeoutMs ?? 10_000,
    )
      .catch((e: Error) => {
        throw new GmintError("transport", e.message);
      })
      .finally(() => socket.destroy());
    if (!res.contentType.startsWith("application/gmint-res+jws")) throw unsignedRefusal(res);

    const verify = () =>
      verifyResponse(res.body, {
        serverKeys: this.serverKeys.get,
        // The bytes sent stand where the signed request does on the client listener; of the
        // payload only what was asked for is read.
        request: {
          jws: body,
          encPrivate: key.privateKey,
          payload: { req: request } as BuiltRequest["payload"],
        },
        clientKid: OIDC_CLIENT_KID,
        cb,
      });
    let verdict = verify();
    if (!verdict.ok && verdict.reason === "response_unknown_key") {
      await this.serverKeys.learn();
      verdict = verify();
    }
    if (!verdict.ok) throw new GmintError("untrusted", verdict.reason);
    const answer = verdict.value;
    if (answer.status !== "issued")
      throw new GmintError(
        answer.status === "refused" ? answer.code : "approval_required",
        "refused",
      );
    const { credential, expires_at, scope, hashed } = answer.issued;
    return new GmintToken(credential, new Date(expires_at), scope, hashed, (secret) =>
      revokeToken(secret, this.o.githubApi),
    );
  }

  /** The statement of the server keys, or null from a listener that serves none: the pins stay. */
  private async fetchServerKeys(): Promise<string | null> {
    const socket = await this.connect();
    const res = await getOnSocket(
      socket,
      this.host,
      SERVER_KEYS_PATH,
      this.o.timeoutMs ?? 10_000,
    ).finally(() => socket.destroy());
    if (res.status === 404) return null;
    if (res.status !== 200 || !res.contentType.startsWith(SERVER_KEYS_CONTENT_TYPE))
      throw new GmintError("transport", `server keys: HTTP ${res.status}`);
    return res.body.trim();
  }

  private connect(): Promise<TLSSocket> {
    return new Promise((resolve, reject) => {
      const s = connect({
        host: this.o.connectTo?.host ?? this.host,
        port: this.o.connectTo?.port ?? this.port,
        servername: this.host,
        ca: this.o.ca,
        // Whatever NODE_TLS_REJECT_UNAUTHORIZED says: the job's OIDC token goes over this.
        rejectUnauthorized: true,
        minVersion: "TLSv1.3",
        timeout: this.o.timeoutMs ?? 10_000,
      });
      s.once("secureConnect", () => resolve(s));
      s.once("error", (e) => reject(new GmintError("transport", e.message)));
      s.once("timeout", () => {
        s.destroy();
        reject(new GmintError("transport", "timeout"));
      });
    });
  }
}
