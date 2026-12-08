/**
 * The three calls a sign-in screen makes for a company's own sign-in, as the
 * service reads them.
 */

import { describe, expect, it } from "vitest";
import { createIdentityClient } from "./client.js";
import { IdentityError } from "./types.js";

function client(status: number, body: unknown) {
  const seen: { url: string; method: string; body: unknown }[] = [];
  const sso = createIdentityClient({
    baseUrl: "https://sso.example.test/",
    appSlug: "a-product",
    appSecret: "not-a-real-secret",
    fetchImpl: async (input, init) => {
      seen.push({
        url: String(input),
        method: init?.method ?? "GET",
        body: typeof init?.body === "string" ? (JSON.parse(init.body) as unknown) : undefined,
      });
      return new Response(JSON.stringify(body), { status });
    },
  });
  return { sso, seen };
}

describe("a company's own sign-in", () => {
  it("routes an address, starts at the slug and exchanges the code", async () => {
    const { sso, seen } = client(200, { kind: "none" });

    await sso.routeSignIn("someone@company.example");
    await sso.startCompanySignIn("a/company", "https://app.example.test/callback?state=x");
    await sso.completeCompanySignIn("a-handoff-code");

    expect(seen).toEqual([
      {
        url: "https://sso.example.test/api/v1/apps/connections/route",
        method: "POST",
        body: { address: "someone@company.example" },
      },
      {
        url: "https://sso.example.test/api/v1/apps/connections/a%2Fcompany/start",
        method: "POST",
        body: { returnTo: "https://app.example.test/callback?state=x" },
      },
      {
        url: "https://sso.example.test/api/v1/apps/connections/complete",
        method: "POST",
        body: { code: "a-handoff-code" },
      },
    ]);
  });

  it("throws a refusal with what it says to do next", async () => {
    const refusal = { kind: "another_connection", slug: "the-group" };
    const { sso } = client(403, { message: "this address signs in through its group", refusal });

    const error = await sso
      .completeCompanySignIn("a-handoff-code")
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(IdentityError);
    expect(error).toMatchObject({ status: 403, body: { refusal } });
  });
});
