/**
 * The hosted sign-in from the application's side: the address it sends the
 * browser to, and the exchange of the code that comes back.
 */

import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createIdentityClient } from "./client";
import { verifyState } from "./hosted";

const SECRET = "gpsso_a-secret-that-looks-like-one";
const RETURN = "https://gadvisory.example.test/auth/gpid/callback";

function aClient(fetchImpl: typeof fetch = async () => new Response(null, { status: 500 })) {
  return createIdentityClient({
    baseUrl: "https://accounts.example.test/",
    appSlug: "gadvisory",
    appSecret: SECRET,
    fetchImpl,
  });
}

describe("starting a hosted sign-in", () => {
  it("names the product and the address and carries the verifier's S256 digest, never the verifier", () => {
    const started = aClient().startHostedSignIn(RETURN);
    const url = new URL(started.url);

    expect(`${url.origin}${url.pathname}`).toBe(
      "https://accounts.example.test/api/v1/apps/handoff/authorize",
    );
    expect(url.searchParams.get("app")).toBe("gadvisory");
    expect(url.searchParams.get("return_to")).toBe(RETURN);
    expect(url.searchParams.get("state")).toBe(started.state);
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("code_challenge")).toBe(
      createHash("sha256").update(started.codeVerifier).digest("base64url"),
    );
    expect(started.url).not.toContain(started.codeVerifier);
    expect(url.searchParams.has("max_age")).toBe(false);
  });

  it("makes a verifier the service accepts and a fresh pair every time", () => {
    const one = aClient().startHostedSignIn(RETURN);
    const two = aClient().startHostedSignIn(RETURN);

    expect(one.codeVerifier).toMatch(/^[A-Za-z0-9_-]{43,128}$/u);
    expect(one.state.length).toBeGreaterThanOrEqual(8);
    expect(one.codeVerifier).not.toBe(two.codeVerifier);
    expect(one.state).not.toBe(two.state);
  });

  it("asks for a recent sign-in when told to", () => {
    const url = new URL(aClient().startHostedSignIn(RETURN, 300).url);

    expect(url.searchParams.get("max_age")).toBe("300");
  });
});

describe("completing a hosted sign-in", () => {
  it("posts the code, the address and the verifier with the application's secret", async () => {
    let seen: Request | undefined;
    const issued = {
      token: "a-session-token",
      expiresAt: "2026-12-08T20:00:00.000Z",
      subject: "sub-1",
      authAt: "2026-12-08T08:00:00.000Z",
      methods: ["passkey"],
    };
    const client = aClient(async (input, init) => {
      seen = new Request(input as string, init as RequestInit);
      return new Response(JSON.stringify(issued), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });

    const session = await client.completeHostedSignIn({
      code: "c".repeat(43),
      returnTo: RETURN,
      codeVerifier: "v".repeat(43),
    });

    expect(session).toEqual(issued);
    expect(seen?.method).toBe("POST");
    expect(seen?.url).toBe("https://accounts.example.test/api/v1/apps/handoff/complete");
    expect(seen?.headers.get("x-gpsso-app")).toBe("gadvisory");
    expect(seen?.headers.get("authorization")).toBe(`Bearer ${SECRET}`);
    expect(await seen?.json()).toEqual({
      code: "c".repeat(43),
      returnTo: RETURN,
      codeVerifier: "v".repeat(43),
    });
  });

  it("states the max age it started with, so the service holds it even if the browser dropped it", async () => {
    let body: unknown;
    const client = aClient(async (_input, init) => {
      body = JSON.parse(String((init as RequestInit).body));
      return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
    });

    await client.completeHostedSignIn({
      code: "c".repeat(43),
      returnTo: RETURN,
      codeVerifier: "v".repeat(43),
      maxAgeSeconds: 300,
    });

    expect(body).toEqual({
      code: "c".repeat(43),
      returnTo: RETURN,
      codeVerifier: "v".repeat(43),
      maxAge: 300,
    });
  });

  it("throws the service's refusal", async () => {
    const client = aClient(
      async () =>
        new Response(JSON.stringify({ statusCode: 401, message: "that sign-in did not work" }), {
          status: 401,
          headers: { "content-type": "application/json" },
        }),
    );

    await expect(
      client.completeHostedSignIn({
        code: "c".repeat(43),
        returnTo: RETURN,
        codeVerifier: "v".repeat(43),
      }),
    ).rejects.toMatchObject({ status: 401 });
  });
});

describe("checking the state", () => {
  it("matches only the state kept for the browser", () => {
    const { state } = aClient().startHostedSignIn(RETURN);

    expect(verifyState(state, state)).toBe(true);
    expect(verifyState(state, `${state}x`)).toBe(false);
    expect(verifyState(state, state.slice(1))).toBe(false);
  });

  it("never matches a missing, empty or repeated state", () => {
    expect(verifyState(undefined, undefined)).toBe(false);
    expect(verifyState(null, "")).toBe(false);
    expect(verifyState("", "")).toBe(false);
    expect(verifyState("a-state-of-some-length", undefined)).toBe(false);
    expect(
      verifyState("a-state-of-some-length", ["a-state-of-some-length", "a-state-of-some-length"]),
    ).toBe(false);
  });
});
