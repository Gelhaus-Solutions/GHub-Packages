import { describe, expect, it } from "vitest";
import { createIdentityClient } from "./client.js";

function client() {
  const calls: { url: string; body: unknown }[] = [];
  let state = "restricted";
  const sso = createIdentityClient({
    baseUrl: "https://identity.example.test",
    appSlug: "product",
    appSecret: "secret",
    fetchImpl: (async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(init.body as string) });
      if (url.endsWith("/terms/accept")) state = "agreed";
      const answer = { active: true, state, terms: { state }, revalidateWithin: 60 };
      return new Response(JSON.stringify(answer), { status: 200 });
    }) as typeof fetch,
  });
  return { sso, calls };
}

describe("accepting Identity's terms", () => {
  it("says yes for the session and stops believing what it had cached", async () => {
    const { sso, calls } = client();
    expect((await sso.resolve("a-token", 0)).terms?.state).toBe("restricted");

    await sso.acceptTerms("a-token");

    expect(calls[1]).toEqual({
      url: "https://identity.example.test/api/v1/apps/terms/accept",
      body: { token: "a-token", acceptTerms: true },
    });
    expect((await sso.resolve("a-token", 1)).terms?.state).toBe("agreed");
  });
});
