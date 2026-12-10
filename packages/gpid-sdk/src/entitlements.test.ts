import { describe, expect, it } from "vitest";
import { EntitlementsCache, allowanceAdmits, closedEntitlements, flagOn } from "./entitlements.js";
import type { EntitlementsResult } from "./types.js";
import { createIdentityClient } from "./index.js";

const answer = (over: Partial<EntitlementsResult> = {}): EntitlementsResult => ({
  hold: null,
  allowances: [
    { key: "domains", kind: "ceiling", value: 5, windowSeconds: null, source: "default" },
    { key: "mirrors", kind: "ceiling", value: null, windowSeconds: null, source: "organisation" },
    { key: "exits", kind: "switch", value: 0, windowSeconds: null, source: "default" },
    { key: "retention", kind: "floor", value: 30, windowSeconds: null, source: "default" },
  ],
  flags: { beta: true, off: false },
  freshForSeconds: 60,
  version: "v1",
  ...over,
});

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function clientThat(respond: () => Response | Promise<Response>, calls = { n: 0 }) {
  return createIdentityClient({
    baseUrl: "https://id.example.test",
    appSlug: "app",
    appSecret: "gpsso_secret",
    fetchImpl: async () => {
      calls.n += 1;
      return respond();
    },
  });
}

describe("reading an answer the way every product should", () => {
  it("treats an absent flag as off", () => {
    expect(flagOn(answer(), "beta")).toBe(true);
    expect(flagOn(answer(), "off")).toBe(false);
    expect(flagOn(answer(), "never.defined")).toBe(false);
  });

  it("admits up to the cap, grandfathers an account over it, and admits unlimited", () => {
    expect(allowanceAdmits(answer(), "domains", 4)).toBe(true);
    expect(allowanceAdmits(answer(), "domains", 5)).toBe(false);
    expect(allowanceAdmits(answer(), "domains", 9)).toBe(false);
    expect(allowanceAdmits(answer(), "domains", 3, 3)).toBe(false);
    expect(allowanceAdmits(answer(), "mirrors", 10_000)).toBe(true);
  });

  it("admits nothing for a switch that is off, a floor, an unknown key or a held subject", () => {
    expect(allowanceAdmits(answer(), "exits", 0)).toBe(false);
    expect(allowanceAdmits(answer(), "retention", 0)).toBe(false);
    expect(allowanceAdmits(answer(), "nothing", 0)).toBe(false);
    const held = answer({
      hold: { id: "h", kind: "restrict", reason: "r", expiresAt: null, appealable: true },
    });
    expect(allowanceAdmits(held, "domains", 0)).toBe(false);
  });

  it("answers closed with every flag off and nothing admitted", () => {
    const closed = closedEntitlements();
    expect(closed.closed).toBe(true);
    expect(flagOn(closed, "beta")).toBe(false);
    expect(allowanceAdmits(closed, "domains", 0)).toBe(false);
  });
});

describe("the cache", () => {
  const input = { subject: "p1" };

  it("keeps an answer for as long as the service said and not longer", () => {
    const cache = new EntitlementsCache();
    cache.set(input, answer(), 0);
    expect(cache.get(input, 59_000)).toBeDefined();
    expect(cache.get(input, 60_000)).toBeUndefined();
  });

  it("keeps a person's answers apart by company, and forgets them together", () => {
    const cache = new EntitlementsCache();
    cache.set(input, answer(), 0);
    cache.set({ subject: "p1", org: "acme" }, answer({ version: "v2" }), 0);
    expect(cache.get({ subject: "p1", org: "acme" }, 1)?.version).toBe("v2");
    cache.forget("p1");
    expect(cache.get(input, 1)).toBeUndefined();
    expect(cache.get({ subject: "p1", org: "acme" }, 1)).toBeUndefined();
  });

  it("serves a stale answer only inside grace", () => {
    const cache = new EntitlementsCache();
    cache.set(input, answer(), 0);
    expect(cache.getStale(input, 60_000 + 1_000)?.staleSeconds).toBe(1);
    expect(cache.getStale(input, 60_000 + 3_600_000)).toBeUndefined();
  });

  it("does not hold an answer the service said to use once", () => {
    const cache = new EntitlementsCache();
    cache.set(input, answer({ freshForSeconds: 0 }), 0);
    expect(cache.get(input, 0)).toBeUndefined();
  });
});

describe("asking the service", () => {
  const input = { subject: "p1" };

  it("asks once inside the window", async () => {
    const calls = { n: 0 };
    const client = clientThat(() => json(answer()), calls);
    await client.entitlements(input, 0);
    await client.entitlements(input, 30_000);
    expect(calls.n).toBe(1);
  });

  it("throws in an outage on the path that creates, rather than guess", async () => {
    const client = clientThat(() => new Response("down", { status: 503 }));
    await expect(client.entitlements(input, 0)).rejects.toThrow();
  });

  it("serves the held answer on a read path in an outage, and says so", async () => {
    let up = true;
    const client = clientThat(() => (up ? json(answer()) : new Response("down", { status: 503 })));
    await client.entitlementsForRead(input, 0);
    up = false;
    const resolved = await client.entitlementsForRead(input, 90_000);
    expect(resolved.from).toBe("grace");
    expect(resolved.outage?.staleSeconds).toBe(30);
    expect(flagOn(resolved.answer, "beta")).toBe(true);
  });

  it("answers closed when nothing was held, never throwing for an outage", async () => {
    const client = clientThat(() => new Response("down", { status: 503 }));
    const resolved = await client.entitlementsForRead(input, 0);
    expect(resolved.from).toBe("closed");
    expect(resolved.answer.closed).toBe(true);
  });

  it("keeps a hold last seen in force through an outage", async () => {
    const held = answer({
      hold: { id: "h", kind: "suspend", reason: "r", expiresAt: null, appealable: true },
    });
    let up = true;
    const client = clientThat(() => (up ? json(held) : new Response("down", { status: 503 })));
    await client.entitlementsForRead(input, 0);
    up = false;
    const resolved = await client.entitlementsForRead(input, 120_000);
    expect(resolved.answer.hold?.kind).toBe("suspend");
  });

  it("still throws for a refusal the service gave", async () => {
    const client = clientThat(() => json({ message: "unknown subject" }, 404));
    await expect(client.entitlementsForRead(input, 0)).rejects.toThrow();
  });
});

describe("publishing what this product allows", () => {
  it("puts the whole list at the product door and reads it back", async () => {
    const seen: { method: string; url: string; body: unknown }[] = [];
    const client = createIdentityClient({
      baseUrl: "https://id.example.test",
      appSlug: "app",
      appSecret: "gpsso_secret",
      fetchImpl: async (input: string | URL | Request, init?: RequestInit) => {
        const method = init?.method ?? "GET";
        seen.push({
          method,
          url: String(input),
          body: typeof init?.body === "string" ? (JSON.parse(init.body) as unknown) : undefined,
        });
        return method === "PUT"
          ? json({
              published: 1,
              created: ["workload.rules_per_issuer"],
              changed: [],
              withdrawn: [],
            })
          : json({
              allowances: [
                {
                  key: "workload.rules_per_issuer",
                  kind: "ceiling",
                  label: "Rules per issuer",
                  unit: "rules",
                  defaultValue: 200,
                  windowSeconds: null,
                },
              ],
            });
      },
    });
    const rules = {
      key: "workload.rules_per_issuer",
      kind: "ceiling",
      label: "Rules per issuer",
      unit: "rules",
      defaultValue: 200,
    } as const;

    expect(await client.publishAllowances([rules])).toEqual({
      published: 1,
      created: ["workload.rules_per_issuer"],
      changed: [],
      withdrawn: [],
    });
    expect((await client.publishedAllowances()).map((one) => one.key)).toEqual([
      "workload.rules_per_issuer",
    ]);
    expect(seen.map((one) => `${one.method} ${new URL(one.url).pathname}`)).toEqual([
      "PUT /api/v1/apps/allowances",
      "GET /api/v1/apps/allowances",
    ]);
    expect(seen[0]?.body).toEqual({ allowances: [rules] });
  });
});
