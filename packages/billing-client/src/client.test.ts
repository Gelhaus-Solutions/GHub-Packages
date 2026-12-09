/**
 * A product asking Billing, against a stand-in for the network, and over a real
 * socket for what only a real `fetch` can show.
 */

import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import {
  BILLING_RESOURCE,
  BillingUnavailable,
  createBillingClient,
  type BillingClientOptions,
  type FetchLike,
} from "./index.js";

interface Seen {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string | undefined;
  redirect: RequestInit["redirect"];
}

type Scripted = Response | Promise<Response> | Error | "hang";

function respond(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** A fetch that records each call and answers from a script, in order. */
function script(answers: Scripted[]): { fetch: FetchLike; seen: Seen[] } {
  const seen: Seen[] = [];
  const fake: FetchLike = (url, init) => {
    seen.push({
      url,
      method: init.method ?? "GET",
      headers: init.headers as Record<string, string>,
      body: init.body as string | undefined,
      redirect: init.redirect,
    });
    const next = answers.shift();
    if (next === undefined) throw new Error("the script ran out");
    if (next === "hang") {
      return new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(init.signal?.reason as Error));
      });
    }
    if (next instanceof Error) return Promise.reject(next);
    return Promise.resolve(next);
  };
  return { fetch: fake, seen };
}

const TOKEN = { access_token: "tok-1", token_type: "Bearer", expires_in: 300 };
const ANSWER = {
  version: "abc",
  apps: [
    {
      appId: "gadvisory",
      tier: "free",
      features: ["teams"],
      limits: [{ limitKey: "advisories", kind: "allowance", value: 25 }],
    },
  ],
};
const NEWER = { version: "def", apps: [] };

function client(fetchLike: FetchLike, over: Partial<BillingClientOptions> = {}) {
  return createBillingClient({
    baseUrl: "https://bill.example.test/",
    tokenUrl: "https://id.example.test/api/v1/oidc/token",
    clientId: "gadvisory",
    clientSecret: "the-secret",
    fetch: fetchLike,
    ...over,
  });
}

describe("the token", () => {
  it("is asked for as the product's own application, for Billing", async () => {
    const { fetch, seen } = script([respond(200, TOKEN), respond(200, ANSWER)]);
    await client(fetch).entitlementSince("org1", null);
    const form = new URLSearchParams(seen[0]?.body);
    expect(form.get("grant_type")).toBe("client_credentials");
    expect(form.get("client_id")).toBe("gadvisory");
    expect(form.get("client_secret")).toBe("the-secret");
    expect(form.get("resource")).toBe(BILLING_RESOURCE);
    expect(seen[1]?.headers["authorization"]).toBe("Bearer tok-1");
    expect(seen[1]?.body).toBeUndefined();
    expect(seen.map((one) => one.redirect)).toEqual(["error", "error"]);
  });

  it("is kept until it nearly ends, then asked for again", async () => {
    let clock = 0;
    const { fetch, seen } = script([
      respond(200, TOKEN),
      respond(200, ANSWER),
      respond(200, ANSWER),
      respond(200, { ...TOKEN, access_token: "tok-2" }),
      respond(200, ANSWER),
    ]);
    const billing = client(fetch, { now: () => clock });
    await billing.entitlementSince("org1", null);
    clock = 200_000;
    await billing.entitlementSince("org1", null);
    expect(seen.filter((one) => one.url.includes("oidc"))).toHaveLength(1);
    clock = 280_000;
    await billing.entitlementSince("org1", null);
    expect(seen[4]?.headers["authorization"]).toBe("Bearer tok-2");
  });

  it("is asked for once more when Billing says it is not good, and only once", async () => {
    const { fetch, seen } = script([
      respond(200, TOKEN),
      respond(401),
      respond(200, { ...TOKEN, access_token: "tok-2" }),
      respond(200, ANSWER),
    ]);
    const read = await client(fetch).entitlementSince("org1", null);
    expect(read.kind).toBe("answer");
    expect(seen[3]?.headers["authorization"]).toBe("Bearer tok-2");

    const again = script([respond(200, TOKEN), respond(401), respond(200, TOKEN), respond(401)]);
    await expect(client(again.fetch).entitlementSince("org1", null)).rejects.toMatchObject({
      name: "BillingUnavailable",
      status: 401,
    });
    expect(again.seen).toHaveLength(4);
  });

  it("is a failure, not a crash, when Identity will not mint one", async () => {
    const refused = script([respond(400, { error: "invalid_target" })]);
    await expect(client(refused.fetch).entitlementSince("org1", null)).rejects.toMatchObject({
      message: expect.stringContaining("would not mint"),
      status: 400,
    });
    for (const body of [null, {}, { access_token: "tok" }]) {
      const { fetch } = script([respond(200, body)]);
      await expect(client(fetch).entitlementSince("org1", null)).rejects.toThrow(/not a token/u);
    }
    const down = script([new Error("ECONNREFUSED")]);
    await expect(client(down.fetch).entitlementSince("org1", null)).rejects.toThrow(
      /Identity could not be reached/u,
    );
  });
});

describe("reading for a product that keeps the answer itself", () => {
  it("sends the held version back, and reads a 304 as unchanged", async () => {
    const { fetch, seen } = script([respond(200, TOKEN), respond(304)]);
    const read = await client(fetch).entitlementSince("org 1", "abc");
    expect(read).toEqual({ kind: "unchanged" });
    expect(seen[1]?.url).toBe("https://bill.example.test/api/v1/entitlements/org%201");
    expect(seen[1]?.headers["if-none-match"]).toBe('"abc"');
  });

  it("sends no tag when nothing is held, and does not believe a 304 then", async () => {
    const { fetch, seen } = script([respond(200, TOKEN), respond(304)]);
    await expect(client(fetch).entitlementSince("org1", null)).rejects.toBeInstanceOf(
      BillingUnavailable,
    );
    expect(seen[1]?.headers["if-none-match"]).toBeUndefined();
  });

  it("reads an entitlement, dropping fields it does not know", async () => {
    const [app] = ANSWER.apps;
    const wider = {
      ...ANSWER,
      extra: 1,
      apps: [{ ...app, since: "2026-01-01", limits: [{ ...app?.limits[0], unit: "x" }] }],
    };
    const { fetch } = script([respond(200, TOKEN), respond(200, wider)]);
    const read = await client(fetch).entitlementSince("org1", null);
    expect(read).toEqual({ kind: "answer", answer: ANSWER });
  });

  it("is unavailable for anything that is not an entitlement", async () => {
    const [app] = ANSWER.apps;
    const bodies: unknown[] = [
      { nope: true },
      { version: "", apps: [] },
      { version: "abc", apps: {} },
      { version: "abc", apps: [{ ...app, tier: null }] },
      { version: "abc", apps: [{ ...app, features: [1] }] },
      { version: "abc", apps: [{ ...app, limits: [{ ...app?.limits[0], kind: "rate" }] }] },
      { version: "abc", apps: [{ ...app, limits: [{ ...app?.limits[0], value: 1.5 }] }] },
    ];
    for (const body of bodies) {
      const { fetch } = script([respond(200, TOKEN), respond(200, body)]);
      await expect(client(fetch).entitlementSince("org1", null)).rejects.toThrow(
        /not an entitlement/u,
      );
    }
  });

  it("is unavailable for a refusal, a 5xx, no JSON, no connection and silence", async () => {
    const cases: Scripted[] = [
      respond(503),
      respond(403),
      new Response("<html>", { status: 200 }),
      new Error("ECONNREFUSED"),
      "hang",
    ];
    for (const answer of cases) {
      const { fetch } = script([respond(200, TOKEN), answer]);
      await expect(
        client(fetch, { timeoutMs: 20 }).entitlementSince("org1", null),
      ).rejects.toBeInstanceOf(BillingUnavailable);
    }
  });
});

describe("reading with the client holding the answer", () => {
  it("sends the version it holds, and serves what it holds when unchanged", async () => {
    const { fetch, seen } = script([
      respond(200, TOKEN),
      respond(200, ANSWER),
      respond(304),
      respond(200, NEWER),
      respond(304),
    ]);
    const billing = client(fetch);
    expect(await billing.entitlement("org1")).toEqual({ answer: ANSWER, stale: null });
    expect(await billing.entitlement("org1")).toEqual({ answer: ANSWER, stale: null });
    expect(await billing.entitlement("org1")).toEqual({ answer: NEWER, stale: null });
    expect(await billing.entitlement("org1")).toEqual({ answer: NEWER, stale: null });
    expect(seen.slice(1).map((one) => one.headers["if-none-match"])).toEqual([
      undefined,
      '"abc"',
      '"abc"',
      '"def"',
    ]);
  });

  it("holds each company's answer apart", async () => {
    const { fetch, seen } = script([
      respond(200, TOKEN),
      respond(200, ANSWER),
      respond(200, NEWER),
    ]);
    const billing = client(fetch);
    await billing.entitlement("org1");
    expect((await billing.entitlement("org2")).answer).toEqual(NEWER);
    expect(seen[2]?.headers["if-none-match"]).toBeUndefined();
  });

  it("serves the held answer, marked stale, when Billing cannot be asked", async () => {
    const { fetch } = script([
      respond(200, TOKEN),
      respond(200, ANSWER),
      respond(503),
      respond(304),
    ]);
    const billing = client(fetch);
    await billing.entitlement("org1");
    const during = await billing.entitlement("org1");
    expect(during.answer).toEqual(ANSWER);
    expect(during.stale).toMatchObject({ status: 503 });
    expect((await billing.entitlement("org1")).stale).toBeNull();
  });

  it("keeps the newer answer when an older read comes back after it", async () => {
    let release: (response: Response) => void = () => {};
    const slow = new Promise<Response>((resolve) => {
      release = resolve;
    });
    const { fetch } = script([
      respond(200, TOKEN),
      respond(200, ANSWER),
      slow,
      respond(200, NEWER),
      respond(503),
    ]);
    const billing = client(fetch);
    await billing.entitlement("org1");
    const first = billing.entitlement("org1");
    await billing.entitlement("org1");
    release(respond(304));
    await first;
    expect((await billing.entitlement("org1")).answer).toEqual(NEWER);
  });

  it("fails when it holds nothing and Billing cannot be asked", async () => {
    const { fetch } = script([respond(200, TOKEN), respond(503)]);
    await expect(client(fetch).entitlement("org1")).rejects.toBeInstanceOf(BillingUnavailable);
  });
});

describe("stating the features and limits", () => {
  it("puts them under the product's own name, with nothing Billing would refuse", async () => {
    const { fetch, seen } = script([respond(200, TOKEN), respond(200, {})]);
    await client(fetch).declare({
      version: "1.2.0",
      features: [{ key: "teams", description: "Teams.", since: "1.0" } as { key: string }],
      limits: [
        { key: "advisories", kind: "allowance", period: "monthly" },
        { key: "members", kind: "ceiling", period: "monthly" } as {
          key: string;
          kind: "ceiling";
        },
      ],
    });
    expect(seen[1]?.method).toBe("PUT");
    expect(seen[1]?.url).toBe("https://bill.example.test/api/v1/apps/gadvisory/declaration");
    expect(seen[1]?.headers["content-type"]).toBe("application/json");
    expect(JSON.parse(seen[1]?.body ?? "{}")).toStrictEqual({
      version: "1.2.0",
      memberScope: null,
      features: [{ key: "teams", description: "Teams." }],
      limits: [
        { key: "advisories", kind: "allowance", period: "monthly" },
        { key: "members", kind: "ceiling" },
      ],
    });
  });

  it("is unavailable when Billing refuses it", async () => {
    const { fetch } = script([respond(200, TOKEN), respond(400)]);
    await expect(
      client(fetch).declare({ version: "1", features: [], limits: [] }),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe("the address", () => {
  it("must be an http or https URL", () => {
    const { fetch } = script([]);
    expect(() => client(fetch, { baseUrl: "bill.example.test" })).toThrow(TypeError);
    expect(() => client(fetch, { baseUrl: "ftp://bill.example.test" })).toThrow(TypeError);
  });
});

describe("over a real socket", () => {
  let server: Server | undefined;

  afterEach(() => {
    server?.closeAllConnections();
    server?.close();
  });

  async function listen(handler: RequestListener): Promise<string> {
    server = createServer(handler);
    await new Promise<void>((resolve) => server?.listen(0, "127.0.0.1", resolve));
    return `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
  }

  function real(origin: string) {
    return createBillingClient({
      baseUrl: origin,
      tokenUrl: `${origin}/token`,
      clientId: "gadvisory",
      clientSecret: "the-secret",
      timeoutMs: 200,
    });
  }

  it("gives up on a body that never ends", async () => {
    const origin = await listen((request, response) => {
      response.writeHead(200, { "content-type": "application/json" });
      if (request.url === "/token") response.end(JSON.stringify(TOKEN));
      else response.write('{"version":');
    });
    await expect(real(origin).entitlementSince("org1", null)).rejects.toThrow(
      /did not answer in time/u,
    );
  });

  it("does not follow a redirect with the secret", async () => {
    const asked: string[] = [];
    const origin = await listen((request, response) => {
      asked.push(request.url ?? "");
      response.writeHead(307, { location: "/elsewhere" });
      response.end();
    });
    await expect(real(origin).entitlementSince("org1", null)).rejects.toBeInstanceOf(
      BillingUnavailable,
    );
    expect(asked).toEqual(["/token"]);
  });
});
