/**
 * A product asking GPlatform Billing what a company holds of it, and telling
 * Billing what the product can state.
 *
 * The product proves itself with a token GPlatform Identity mints for Billing:
 * the `client_credentials` grant with the product's own client secret. The
 * secret goes to Identity only. The token is kept until it is about to end.
 *
 * Every request has a deadline that covers the whole answer, and no redirect is
 * followed, because every request carries a secret or a token.
 */

import {
  declarationBody,
  isRecord,
  readEntitlement,
  type AppDeclaration,
  type EntitlementAnswer,
} from "./wire.js";

/** Billing's name as a resource: the audience of the token. */
export const BILLING_RESOURCE = "urn:gplatform:billing";

const DEFAULT_TIMEOUT_MS = 5_000;
/** A token is replaced this long before it ends. */
const TOKEN_MARGIN_MS = 30_000;

/** What `fetch` this package calls. The global one unless a caller passes another. */
export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

/**
 * Billing could not be asked, or did not answer in a way that can be used.
 * `status` is the HTTP status of the refusing answer, from Billing or from
 * Identity's token endpoint, and null where there was none to go by.
 */
export class BillingUnavailable extends Error {
  override readonly name: string = "BillingUnavailable";

  constructor(
    reason: string,
    readonly status: number | null = null,
  ) {
    super(reason);
  }
}

export interface BillingClientOptions {
  /** Billing's address without `/api`, such as `https://bill.gplatform.org`. */
  baseUrl: string;
  /** Identity's token endpoint. */
  tokenUrl: string;
  /** The product's client id at Identity, which is its app id in Billing. */
  clientId: string;
  clientSecret: string;
  /** One request, 5 seconds unless given. */
  timeoutMs?: number;
  fetch?: FetchLike;
  now?: () => number;
}

/** What a company holds, current or the last answer this process was given. */
export interface Entitlement {
  answer: EntitlementAnswer;
  /** Null when Billing has just confirmed it; otherwise why it could not. */
  stale: BillingUnavailable | null;
}

export type EntitlementRead = { kind: "unchanged" } | { kind: "answer"; answer: EntitlementAnswer };

export interface BillingClient {
  /** State the product's features and limits. At start-up. */
  declare(declaration: AppDeclaration): Promise<void>;
  /**
   * What the company holds. Billing is asked every time; the answer is held in
   * memory so that an unchanged one is not sent again, and is served, marked
   * stale, when Billing cannot be asked. Throws BillingUnavailable only when
   * nothing is held.
   */
  entitlement(orgId: string): Promise<Entitlement>;
  /**
   * The same read for a product that keeps the answer itself: pass the version
   * it holds, or null. Nothing is held here, and every failure throws.
   */
  entitlementSince(orgId: string, version: string | null): Promise<EntitlementRead>;
}

interface Answer {
  status: number;
  text: string;
}

export function createBillingClient(options: BillingClientOptions): BillingClient {
  const baseUrl = baseUrlOf(options.baseUrl);
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const send: FetchLike = options.fetch ?? fetch;
  const now = options.now ?? Date.now;
  let token: { value: string; until: number } | undefined;
  const held = new Map<string, EntitlementAnswer>();

  async function request(
    who: "Billing" | "Identity",
    url: string,
    init: RequestInit,
  ): Promise<Answer> {
    try {
      const response = await send(url, {
        ...init,
        redirect: "error",
        signal: AbortSignal.timeout(timeoutMs),
      });
      return { status: response.status, text: await response.text() };
    } catch (error) {
      const late =
        error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
      throw new BillingUnavailable(
        `${who} ${late ? "did not answer in time" : "could not be reached"}`,
      );
    }
  }

  async function bearer(): Promise<string> {
    if (token !== undefined && token.until > now()) return token.value;
    const answer = await request("Identity", options.tokenUrl, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: options.clientId,
        client_secret: options.clientSecret,
        resource: BILLING_RESOURCE,
      }).toString(),
    });
    if (answer.status !== 200) {
      throw new BillingUnavailable(
        `Identity would not mint a token (${String(answer.status)})`,
        answer.status,
      );
    }
    const body = jsonOf(answer);
    if (!isRecord(body)) throw new BillingUnavailable("Identity's token answer was not a token");
    const { access_token: value, expires_in: seconds } = body;
    if (typeof value !== "string" || typeof seconds !== "number") {
      throw new BillingUnavailable("Identity's token answer was not a token");
    }
    token = { value, until: now() + seconds * 1000 - TOKEN_MARGIN_MS };
    return value;
  }

  /** One call to Billing with a token, and once more with a fresh one on a 401. */
  async function call(
    method: "GET" | "PUT",
    path: string,
    init: { headers?: Record<string, string>; body?: string },
  ): Promise<Answer> {
    const attempt = async (): Promise<Answer> =>
      request("Billing", `${baseUrl}/api/v1/${path}`, {
        method,
        headers: {
          ...init.headers,
          authorization: `Bearer ${await bearer()}`,
          accept: "application/json",
        },
        ...(init.body === undefined ? {} : { body: init.body }),
      });
    let answer = await attempt();
    if (answer.status === 401) {
      token = undefined;
      answer = await attempt();
    }
    if (answer.status !== 200 && answer.status !== 304) {
      throw new BillingUnavailable(`Billing answered ${String(answer.status)}`, answer.status);
    }
    return answer;
  }

  async function entitlementSince(orgId: string, version: string | null): Promise<EntitlementRead> {
    const answer = await call("GET", `entitlements/${encodeURIComponent(orgId)}`, {
      ...(version === null ? {} : { headers: { "if-none-match": `"${version}"` } }),
    });
    if (answer.status === 304) {
      if (version === null) {
        throw new BillingUnavailable("Billing said unchanged to a read that held nothing", 304);
      }
      return { kind: "unchanged" };
    }
    const read = readEntitlement(jsonOf(answer));
    if (read === null) throw new BillingUnavailable("Billing's answer was not an entitlement");
    return { kind: "answer", answer: read };
  }

  return {
    async declare(declaration) {
      await call("PUT", `apps/${encodeURIComponent(options.clientId)}/declaration`, {
        headers: { "content-type": "application/json" },
        body: declarationBody(declaration),
      });
    },

    async entitlement(orgId) {
      const before = held.get(orgId);
      try {
        const read = await entitlementSince(orgId, before?.version ?? null);
        // "unchanged" is only ever the answer to a version, so `before` exists.
        // It is not written back: a read made alongside may hold a newer one.
        if (read.kind === "unchanged") return { answer: before!, stale: null };
        held.set(orgId, read.answer);
        return { answer: read.answer, stale: null };
      } catch (error) {
        const last = held.get(orgId);
        if (last === undefined || !(error instanceof BillingUnavailable)) throw error;
        return { answer: last, stale: error };
      }
    },

    entitlementSince,
  };
}

/** The address with no trailing slash, refused unless it is http or https. */
function baseUrlOf(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new TypeError(`baseUrl ${JSON.stringify(value)} is not a URL.`);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new TypeError(`baseUrl ${JSON.stringify(value)} is not http or https.`);
  }
  return url.href.replace(/\/+$/u, "");
}

function jsonOf(answer: Answer): unknown {
  try {
    return JSON.parse(answer.text) as unknown;
  } catch {
    throw new BillingUnavailable("The answer was not JSON", answer.status);
  }
}
