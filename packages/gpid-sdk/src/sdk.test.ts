/**
 * The two things in this package that can be wrong in a way nobody notices.
 *
 * The cache is one. The service's promise is that ending a session takes effect
 * everywhere inside the window it states, and that promise is made entirely of
 * applications re-asking that often. A cache that holds an answer a minute
 * longer than it was told to turns a sixty second guarantee into whatever felt
 * reasonable to whoever wrote it, and nothing fails until the morning somebody
 * presses the button.
 *
 * The nudge signature is the other. Both halves are in this package so that
 * they cannot drift, and these tests are what says they have not.
 *
 * The outage policy is the third, and it is worse than either: it is only ever
 * exercised when this service is already down, so a bug in it lies dormant
 * until the exact moment nobody has time to look at it. Everything about it is
 * tested against an injected clock and an injected fetch, because the real
 * versions of both only produce the interesting case by accident.
 */

import { describe, expect, it } from "vitest";
import { IntrospectionCache } from "./cache";
import { BILLING_RESOURCE, LINK_RESOURCE, createIdentityClient } from "./client";
import { GRACE_CEILING_SECONDS, OUTAGE_RETRY_SECONDS, isOutage } from "./grace";
import {
  NUDGE_NONCE_HEADER,
  NUDGE_SIGNATURE_HEADER,
  NUDGE_TIMESTAMP_HEADER,
  nudgeKey,
  signNudge,
  signNudgeWithKey,
  verifyNudge,
} from "./nudge";
import { IdentityError, type Introspection } from "./types";

const SECRET = "gpsso_a-secret-that-looks-like-one";

function anAnswer(overrides: Partial<Introspection> = {}): Introspection {
  return {
    active: true,
    subject: "a-pairwise-subject",
    email: "somebody@example.test",
    revalidateWithin: 60,
    ...overrides,
  };
}

describe("the revalidation window", () => {
  it("holds an answer for exactly as long as the service said", () => {
    const cache = new IntrospectionCache();
    cache.set("a-token", anAnswer(), 0);

    expect(cache.get("a-token", 59_999)).toBeDefined();
    expect(cache.get("a-token", 60_000)).toBeUndefined();
  });

  it("cannot be told to hold one for longer", () => {
    // The ceiling is a ceiling. An application that wants to re-ask more often
    // may; one that wants to re-ask less often may not, because that number is
    // the guarantee rather than a suggestion.
    const cache = new IntrospectionCache(10);
    cache.set("a-token", anAnswer({ revalidateWithin: 3_600 }), 0);

    expect(cache.get("a-token", 9_999)).toBeDefined();
    expect(cache.get("a-token", 10_001)).toBeUndefined();
  });

  it("caches nothing at all when told zero", () => {
    const cache = new IntrospectionCache(0);
    cache.set("a-token", anAnswer(), 0);
    expect(cache.get("a-token", 0)).toBeUndefined();
  });

  it("holds no working token, so a heap dump hands over no sessions", () => {
    const cache = new IntrospectionCache();
    cache.set("the-real-token", anAnswer(), 0);
    expect(
      JSON.stringify([...(cache as unknown as { entries: Map<string, unknown> }).entries.keys()]),
    ).not.toContain("the-real-token");
  });

  it("drops one person's entries on a nudge and leaves everybody else's", () => {
    const cache = new IntrospectionCache();
    cache.set("one", anAnswer({ subject: "alice" }), 0);
    cache.set("two", anAnswer({ subject: "alice" }), 0);
    cache.set("three", anAnswer({ subject: "bob" }), 0);

    expect(cache.forgetSubject("alice")).toBe(2);
    expect(cache.get("three", 0)).toBeDefined();
    expect(cache.size).toBe(1);
  });
});

describe("resolving a session", () => {
  it("asks once inside the window and again after it", async () => {
    let calls = 0;
    const client = createIdentityClient({
      baseUrl: "https://accounts.example.test",
      appSlug: "gadvisory",
      appSecret: SECRET,
      fetchImpl: async () => {
        calls += 1;
        return new Response(JSON.stringify(anAnswer()), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      },
    });

    await client.resolve("a-token", 0);
    await client.resolve("a-token", 30_000);
    expect(calls).toBe(1);

    await client.resolve("a-token", 61_000);
    expect(calls).toBe(2);
  });

  it("sends the application header and the secret as a bearer", async () => {
    let seen: Request | undefined;
    const client = createIdentityClient({
      baseUrl: "https://accounts.example.test/",
      appSlug: "gadvisory",
      appSecret: SECRET,
      fetchImpl: async (input, init) => {
        seen = new Request(input as string, init as RequestInit);
        return new Response(JSON.stringify(anAnswer()), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      },
    });

    await client.introspect("a-token");
    expect(seen?.url).toBe("https://accounts.example.test/api/v1/sessions/introspect");
    expect(seen?.headers.get("x-gpsso-app")).toBe("gadvisory");
    expect(seen?.headers.get("authorization")).toBe(`Bearer ${SECRET}`);
  });

  it("raises the service's own sentence rather than a status code", async () => {
    const client = createIdentityClient({
      baseUrl: "https://accounts.example.test",
      appSlug: "gadvisory",
      appSecret: SECRET,
      fetchImpl: async () =>
        new Response(JSON.stringify({ message: "that combination did not work" }), {
          status: 401,
          headers: { "content-type": "application/json" },
        }),
    });

    await expect(client.signIn({ email: "a@example.test", password: "x" })).rejects.toThrow(
      "that combination did not work",
    );
  });

  it("does not cache an answer it never got", async () => {
    const client = createIdentityClient({
      baseUrl: "https://accounts.example.test",
      appSlug: "gadvisory",
      appSecret: SECRET,
      fetchImpl: async () => new Response("nope", { status: 500 }),
    });

    await expect(client.resolve("a-token")).rejects.toThrow();
    expect(client.cache.size).toBe(0);
  });
});

describe("the nudge signature", () => {
  const body = JSON.stringify({ subject: "a-pairwise-subject", scope: "identity" });

  it("checks what it signed", () => {
    const signed = signNudge({ body, appSecret: SECRET, timestamp: 1_700_000_000 });
    const verified = verifyNudge({
      body,
      secrets: SECRET,
      signature: signed.signature,
      timestamp: signed.timestamp,
      nonce: signed.nonce,
      now: 1_700_000_010,
    });

    expect(verified.ok).toBe(true);
    if (!verified.ok) return;
    expect(verified.payload).toEqual({ subject: "a-pairwise-subject", scope: "identity" });
  });

  it("refuses a body edited after signing", () => {
    const signed = signNudge({ body, appSecret: SECRET, timestamp: 1_700_000_000 });
    const verified = verifyNudge({
      body: JSON.stringify({ subject: "somebody-else", scope: "identity" }),
      secrets: SECRET,
      signature: signed.signature,
      timestamp: signed.timestamp,
      nonce: signed.nonce,
      now: 1_700_000_000,
    });

    expect(verified).toMatchObject({ ok: false, rejection: "signature_invalid" });
  });

  it("refuses one signed with another application's secret", () => {
    const signed = signNudge({ body, appSecret: "gpsso_somebody-elses", timestamp: 1_700_000_000 });
    expect(
      verifyNudge({
        body,
        secrets: SECRET,
        signature: signed.signature,
        timestamp: signed.timestamp,
        nonce: signed.nonce,
        now: 1_700_000_000,
      }),
    ).toMatchObject({ ok: false, rejection: "signature_invalid" });
  });

  it("accepts the previous secret, so a rotation is not an outage", () => {
    const signed = signNudge({ body, appSecret: "gpsso_the-new-one", timestamp: 1_700_000_000 });
    expect(
      verifyNudge({
        body,
        secrets: [SECRET, "gpsso_the-new-one"],
        signature: signed.signature,
        timestamp: signed.timestamp,
        nonce: signed.nonce,
        now: 1_700_000_000,
      }).ok,
    ).toBe(true);
  });

  it("refuses one from outside the time window, in either direction", () => {
    const signed = signNudge({ body, appSecret: SECRET, timestamp: 1_700_000_000 });
    const check = (now: number) =>
      verifyNudge({
        body,
        secrets: SECRET,
        signature: signed.signature,
        timestamp: signed.timestamp,
        nonce: signed.nonce,
        now,
      });

    expect(check(1_700_000_299).ok).toBe(true);
    expect(check(1_700_000_301)).toMatchObject({ ok: false, rejection: "stale" });
    expect(check(1_699_999_699)).toMatchObject({ ok: false, rejection: "stale" });
  });

  it("names a missing header rather than calling it a bad signature", () => {
    expect(
      verifyNudge({ body, secrets: SECRET, signature: undefined, timestamp: 1, nonce: "a" }),
    ).toMatchObject({ ok: false, rejection: "malformed" });
  });

  it("agrees with the side that holds the digest and not the secret", () => {
    /**
     * The service stores only the digest of an application secret, so it signs
     * with that column and cannot do anything else. This is the equivalence
     * that makes the arrangement work, and if it ever stops holding, every
     * nudge in the family is refused at once.
     */
    const signed = signNudgeWithKey({
      body,
      key: nudgeKey(SECRET),
      timestamp: 1_700_000_000,
      nonce: "a-fixed-nonce",
    });
    const bySecret = signNudge({
      body,
      appSecret: SECRET,
      timestamp: 1_700_000_000,
      nonce: "a-fixed-nonce",
    });

    expect(signed.signature).toBe(bySecret.signature);
    expect(
      verifyNudge({
        body,
        secrets: SECRET,
        signature: signed.signature,
        timestamp: signed.timestamp,
        nonce: signed.nonce,
        now: 1_700_000_000,
      }).ok,
    ).toBe(true);
  });

  it("says so when the version is one it does not know", () => {
    expect(
      verifyNudge({
        body,
        secrets: SECRET,
        signature: "v9=deadbeef",
        timestamp: 1_700_000_000,
        nonce: "a",
        now: 1_700_000_000,
      }),
    ).toMatchObject({ ok: false, rejection: "unknown_version" });
  });
});

describe("receiving a nudge", () => {
  it("drops that person's cached sessions and says how many", () => {
    const client = createIdentityClient({
      baseUrl: "https://accounts.example.test",
      appSlug: "gadvisory",
      appSecret: SECRET,
    });
    client.cache.set("one", anAnswer({ subject: "alice" }), 0);
    client.cache.set("two", anAnswer({ subject: "bob" }), 0);

    const body = JSON.stringify({ subject: "alice", scope: "identity" });
    const signed = signNudge({ body, appSecret: SECRET, timestamp: 1_700_000_000 });

    const outcome = client.handleNudge(
      body,
      {
        [NUDGE_SIGNATURE_HEADER]: signed.signature,
        [NUDGE_TIMESTAMP_HEADER]: String(signed.timestamp),
        [NUDGE_NONCE_HEADER]: signed.nonce,
      },
      1_700_000_000,
    );

    expect(outcome.ok).toBe(true);
    expect(outcome.dropped).toBe(1);
    expect(client.cache.size).toBe(1);
  });

  it("on a profile change drops the cached answers that carry the address, keeps the checks, and says to pull", () => {
    const client = createIdentityClient({
      baseUrl: "https://accounts.example.test",
      appSlug: "gadvisory",
      appSecret: SECRET,
    });
    client.cache.set("one", anAnswer({ subject: "alice" }), 0);
    client.checks.set(
      { subject: "alice", permission: "app:matters.read" },
      {
        allowed: true,
        reason: "granted",
        role: "viewer",
        decidedBy: "organisation",
        org: { id: "o1", slug: "acme" },
        enterprise: null,
        authoritative: true,
        consistency: "bounded",
        freshForSeconds: 60,
      },
      0,
    );

    const body = JSON.stringify({ subject: "alice", scope: "profile" });
    const signed = signNudge({ body, appSecret: SECRET, timestamp: 1_700_000_000 });
    const outcome = client.handleNudge(
      body,
      {
        [NUDGE_SIGNATURE_HEADER]: signed.signature,
        [NUDGE_TIMESTAMP_HEADER]: String(signed.timestamp),
        [NUDGE_NONCE_HEADER]: signed.nonce,
      },
      1_700_000_000,
    );

    expect(outcome).toMatchObject({ ok: true, dropped: 1, profileChanged: true });
    expect(client.cache.size).toBe(0);
    expect(
      client.checks.get({ subject: "alice", permission: "app:matters.read" }, 1_000),
    ).toBeDefined();
  });

  it("drops what is cached about somebody who moved in a linked scope and says to pull", () => {
    const client = createIdentityClient({
      baseUrl: "https://accounts.example.test",
      appSlug: "gadvisory",
      appSecret: SECRET,
    });
    client.cache.set("one", anAnswer({ subject: "alice" }), 0);

    const body = JSON.stringify({ subject: "alice", scope: "membership" });
    const signed = signNudge({ body, appSecret: SECRET, timestamp: 1_700_000_000 });
    const outcome = client.handleNudge(
      body,
      {
        [NUDGE_SIGNATURE_HEADER]: signed.signature,
        [NUDGE_TIMESTAMP_HEADER]: String(signed.timestamp),
        [NUDGE_NONCE_HEADER]: signed.nonce,
      },
      1_700_000_000,
    );

    expect(outcome).toMatchObject({ ok: true, dropped: 1, membershipChanged: true });
    expect(client.cache.size).toBe(0);
  });

  it("asks for the membership feed and a roster page with only what was given", async () => {
    const asked: string[] = [];
    const client = createIdentityClient({
      baseUrl: "https://accounts.example.test",
      appSlug: "gadvisory",
      appSecret: SECRET,
      fetchImpl: (url) => {
        asked.push(String(url).replace("https://accounts.example.test", ""));
        return Promise.resolve(new Response("{}", { status: 200 }));
      },
    });

    await client.membershipChanges();
    await client.membershipChanges({ since: "41", limit: 10 });
    await client.scopeRoster("link/1", { cursor: "abc" });

    expect(asked).toEqual([
      "/api/v1/apps/membership-changes",
      "/api/v1/apps/membership-changes?since=41&limit=10",
      "/api/v1/apps/scope-links/link%2F1/roster?cursor=abc",
    ]);
  });

  it("drops nothing at all when the signature does not check", () => {
    const client = createIdentityClient({
      baseUrl: "https://accounts.example.test",
      appSlug: "gadvisory",
      appSecret: SECRET,
    });
    client.cache.set("one", anAnswer({ subject: "alice" }), 0);

    const body = JSON.stringify({ subject: "alice", scope: "identity" });
    const outcome = client.handleNudge(body, {}, 1_700_000_000);

    expect(outcome.ok).toBe(false);
    expect(client.cache.size).toBe(1);
  });
});

/**
 * The failure kinds, told apart.
 *
 * The whole policy rests on one distinction: the service being unable to answer
 * against the service answering no. Getting it backwards in either direction is
 * a bad outcome. Treating a 401 as an outage hides a wrong secret behind a
 * working page; treating a 500 as an answer signs everybody out of a product
 * that was fine.
 */
describe("what counts as an outage", () => {
  function refusal(status: number) {
    return new IdentityError(status, "no");
  }

  it("counts the service being unable to answer", () => {
    expect(isOutage(refusal(500))).toBe(true);
    expect(isOutage(refusal(503))).toBe(true);
    // Being told to slow down is not being told the session is bad.
    expect(isOutage(refusal(429))).toBe(true);
    expect(isOutage(new Error("fetch failed"))).toBe(true);
  });

  it("does not count the service answering no", () => {
    expect(isOutage(refusal(400))).toBe(false);
    expect(isOutage(refusal(401))).toBe(false);
    expect(isOutage(refusal(404))).toBe(false);
  });
});

describe("the grace an outage gets", () => {
  it("is never handed out by the ordinary read", () => {
    const cache = new IntrospectionCache();
    cache.set("a-token", anAnswer(), 0);

    // The window is still the window. Holding an answer for an outage does not
    // mean serving it to anybody who asks.
    expect(cache.get("a-token", 61_000)).toBeUndefined();
    expect(cache.getStale("a-token", 61_000)?.staleSeconds).toBe(1);
  });

  it("ends at the ceiling", () => {
    const cache = new IntrospectionCache();
    cache.set("a-token", anAnswer(), 0);

    const lastMoment = (60 + GRACE_CEILING_SECONDS) * 1000 - 1;
    expect(cache.getStale("a-token", lastMoment)).toBeDefined();
    expect(cache.getStale("a-token", lastMoment + 1)).toBeUndefined();
  });

  it("can be shortened and switched off, and never lengthened", () => {
    const short = new IntrospectionCache(Number.POSITIVE_INFINITY, 10);
    short.set("a-token", anAnswer(), 0);
    expect(short.getStale("a-token", 69_000)).toBeDefined();
    expect(short.getStale("a-token", 71_000)).toBeUndefined();

    const none = new IntrospectionCache(Number.POSITIVE_INFINITY, 0);
    none.set("a-token", anAnswer(), 0);
    expect(none.getStale("a-token", 61_000)).toBeUndefined();
  });

  it("does not raise somebody's session from the dead", () => {
    const cache = new IntrospectionCache();
    // The session itself ends two minutes in, which is inside the grace window
    // and has nothing to do with it: no outage makes an expired session live.
    cache.set("a-token", anAnswer({ expiresAt: new Date(120_000).toISOString() }), 0);

    expect(cache.getStale("a-token", 119_000)).toBeDefined();
    expect(cache.getStale("a-token", 121_000)).toBeUndefined();
  });

  it("gives none to an application that asked for no caching", () => {
    // It said it wants to ask every time. An outage is not the moment to decide
    // it meant something else.
    const cache = new IntrospectionCache(0);
    cache.set("a-token", anAnswer(), 0);
    expect(cache.getStale("a-token", 1_000)).toBeUndefined();
  });
});

describe("a read path when the service cannot answer", () => {
  function clientThat(respond: () => Response | Promise<Response>, calls = { n: 0 }) {
    return {
      calls,
      client: createIdentityClient({
        baseUrl: "https://accounts.example.test",
        appSlug: "gadvisory",
        appSecret: SECRET,
        fetchImpl: async () => {
          calls.n += 1;
          return respond();
        },
      }),
    };
  }

  const ok = () =>
    new Response(JSON.stringify(anAnswer()), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  const down = () => new Response("", { status: 503 });

  it("serves what it held, and says that is what it did", async () => {
    let up = true;
    const { client } = clientThat(() => (up ? ok() : down()));

    expect((await client.resolveForRead("a-token", 0)).from).toBe("service");
    up = false;

    const degraded = await client.resolveForRead("a-token", 61_000);
    expect(degraded.from).toBe("grace");
    expect(degraded.answer.active).toBe(true);
    expect(degraded.outage?.staleSeconds).toBe(1);
  });

  it("refuses on a privileged path in the same outage", async () => {
    let up = true;
    const { client } = clientThat(() => (up ? ok() : down()));

    await client.resolve("a-token", 0);
    up = false;

    // The same client, the same token, the same held answer. `resolve` does not
    // reach it, which is the entire policy in one assertion.
    await expect(client.resolve("a-token", 61_000)).rejects.toThrow(IdentityError);
  });

  it("has nothing to serve for a token it never resolved", async () => {
    const { client } = clientThat(down);
    // Grace extends an answer already given. It does not invent one.
    await expect(client.resolveForRead("a-stranger", 0)).rejects.toThrow(IdentityError);
  });

  it("throws when the service answered no, rather than hiding it", async () => {
    let up = true;
    const { client } = clientThat(() =>
      up ? ok() : new Response(JSON.stringify({ message: "no such application" }), { status: 401 }),
    );

    await client.resolveForRead("a-token", 0);
    up = false;

    // A wrong secret behind a working page is the failure nobody finds until
    // the cache empties, which is the argument for this line existing.
    await expect(client.resolveForRead("a-token", 61_000)).rejects.toThrow(/no such application/u);
  });

  it("stops calling a service it has just found to be down", async () => {
    let up = true;
    const counter = { n: 0 };
    const { client } = clientThat(() => (up ? ok() : down()), counter);

    await client.resolveForRead("a-token", 0);
    up = false;
    await client.resolveForRead("a-token", 61_000);
    const afterFirstFailure = counter.n;

    // Without this every read waits out the full timeout, so a page making
    // three of them takes three timeouts to render.
    await client.resolveForRead("a-token", 62_000);
    await client.resolveForRead("a-token", 63_000);
    expect(counter.n).toBe(afterFirstFailure);
  });

  it("tries again once the retry window has passed, and recovers", async () => {
    let up = true;
    const counter = { n: 0 };
    const { client } = clientThat(() => (up ? ok() : down()), counter);

    await client.resolveForRead("a-token", 0);
    up = false;
    await client.resolveForRead("a-token", 61_000);
    const afterFirstFailure = counter.n;

    up = true;
    const back = await client.resolveForRead("a-token", 61_000 + OUTAGE_RETRY_SECONDS * 1000);
    expect(counter.n).toBe(afterFirstFailure + 1);
    expect(back.from).toBe("service");
  });

  it("prefers a fresh answer to a held one, outage or not", async () => {
    let up = true;
    const { client } = clientThat(() => (up ? ok() : down()));

    await client.resolveForRead("a-token", 0);
    up = false;
    // Inside the window, so nothing is asked and nothing is stale.
    expect((await client.resolveForRead("a-token", 30_000)).from).toBe("cache");
  });
});

describe("a token for Integrate's app link", () => {
  it("asks the token endpoint with the client credentials grant, the secret in Basic and the link as the resource", async () => {
    let seen:
      { url: string; method: string; authorization: string | null; body: string } | undefined;
    const client = createIdentityClient({
      baseUrl: "https://accounts.example.test/",
      appSlug: "gadvisory",
      appSecret: SECRET,
      fetchImpl: async (input, init) => {
        const request = new Request(input as string, init as RequestInit);
        seen = {
          url: request.url,
          method: request.method,
          authorization: request.headers.get("authorization"),
          body: await request.text(),
        };
        return new Response(
          JSON.stringify({ access_token: "a.link.token", token_type: "Bearer", expires_in: 300 }),
          {
            status: 200,
            headers: { "content-type": "application/json" },
          },
        );
      },
    });

    const answer = await client.linkToken(1_000);

    expect(answer).toEqual({ token: "a.link.token", expiresAtMs: 301_000 });
    expect(seen?.url).toBe("https://accounts.example.test/api/v1/oidc/token");
    expect(seen?.method).toBe("POST");
    // The secret travels to the token endpoint and nowhere else; Integrate gets the token.
    expect(seen?.authorization).toBe(
      `Basic ${Buffer.from(`gadvisory:${SECRET}`).toString("base64")}`,
    );
    const form = new URLSearchParams(seen?.body ?? "");
    expect(form.get("grant_type")).toBe("client_credentials");
    expect(form.get("resource")).toBe(LINK_RESOURCE);
  });

  it("raises the endpoint's own sentence when it refuses", async () => {
    const client = createIdentityClient({
      baseUrl: "https://accounts.example.test",
      appSlug: "gadvisory",
      appSecret: SECRET,
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            error: "unauthorized_client",
            error_description: "this application may not open the app link",
          }),
          { status: 400, headers: { "content-type": "application/json" } },
        ),
    });

    await expect(client.linkToken()).rejects.toThrow("this application may not open the app link");
    await expect(client.linkToken()).rejects.toBeInstanceOf(IdentityError);
  });

  it("asks for Billing's door the same way, with Billing as the resource", async () => {
    let body = "";
    const client = createIdentityClient({
      baseUrl: "https://accounts.example.test",
      appSlug: "gadvisory",
      appSecret: SECRET,
      fetchImpl: async (_input, init) => {
        body = String(init?.body ?? "");
        return new Response(
          JSON.stringify({
            access_token: "a.billing.token",
            token_type: "Bearer",
            expires_in: 300,
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" },
          },
        );
      },
    });

    await expect(client.billingToken(1_000)).resolves.toEqual({
      token: "a.billing.token",
      expiresAtMs: 301_000,
    });
    expect(new URLSearchParams(body).get("resource")).toBe(BILLING_RESOURCE);
  });
});

describe("asking whose cached facts moved", () => {
  function respondingWith(body: unknown, seen: { url?: string }) {
    return createIdentityClient({
      baseUrl: "https://accounts.example.test",
      appSlug: "gadvisory",
      appSecret: SECRET,
      fetchImpl: async (input, init) => {
        seen.url = new Request(input as string, init as RequestInit).url;
        return new Response(JSON.stringify(body), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      },
    });
  }

  it("asks the profile feed, not the deprovision sweep beside it", async () => {
    // The two are a page of entries with a subject and a cursor apiece, so a
    // wrong path here returns a shape that parses and means something else.
    const seen: { url?: string } = {};
    await respondingWith({ entries: [] }, seen).profileChanges();

    expect(seen.url).toBe("https://accounts.example.test/api/v1/apps/profile-changes");
  });

  it("carries the cursor and the page size it was given", async () => {
    const seen: { url?: string } = {};
    await respondingWith({ entries: [] }, seen).profileChanges({
      since: "2026-09-09T12:00:00.000Z",
      limit: 100,
    });

    const url = new URL(seen.url ?? "");
    expect(url.pathname).toBe("/api/v1/apps/profile-changes");
    expect(url.searchParams.get("since")).toBe("2026-09-09T12:00:00.000Z");
    expect(url.searchParams.get("limit")).toBe("100");
  });

  it("asks for no window at all when given none, which is the right first call", async () => {
    const seen: { url?: string } = {};
    await respondingWith({ entries: [] }, seen).profileChanges();

    expect(new URL(seen.url ?? "").search).toBe("");
  });

  it("hands back the name and the address to write over the local row", async () => {
    const seen: { url?: string } = {};
    const page = await respondingWith(
      {
        entries: [
          {
            subject: "sub-1",
            displayName: "Renamed",
            email: "renamed@example.test",
            since: "2026-09-09T12:00:00.000Z",
          },
        ],
        nextSince: "2026-09-09T12:00:00.000Z",
      },
      seen,
    ).profileChanges();

    expect(page.entries).toHaveLength(1);
    expect(page.entries[0]?.displayName).toBe("Renamed");
    expect(page.entries[0]?.email).toBe("renamed@example.test");
    expect(page.nextSince).toBe("2026-09-09T12:00:00.000Z");
  });
});

describe("the check API's client half", () => {
  const allowed = {
    allowed: true,
    reason: "granted",
    role: "viewer",
    decidedBy: "organisation",
    org: { id: "o1", slug: "acme" },
    enterprise: null,
    authoritative: true,
    consistency: "bounded",
    freshForSeconds: 60,
  } as const;

  function clientAnswering(answers: (() => Response | Promise<Response>)[]) {
    let calls = 0;
    const client = createIdentityClient({
      baseUrl: "https://sso.example.test",
      appSlug: "app",
      appSecret: "gpsso_secret",
      fetchImpl: (async () => {
        const next = answers[Math.min(calls, answers.length - 1)];
        calls += 1;
        if (next === undefined) throw new Error("no answer");
        return next();
      }) as typeof fetch,
    });
    return { client, calls: () => calls };
  }

  const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
  const question = { subject: "s1", permission: "app:matters.read" };

  it("reuses a bounded answer inside its window and asks again after it", async () => {
    const { client, calls } = clientAnswering([() => json(allowed)]);
    await client.check(question, {}, 0);
    await client.check(question, {}, 59_000);
    expect(calls()).toBe(1);
    await client.check(question, {}, 61_000);
    expect(calls()).toBe(2);
  });

  it("never caches a strong answer", async () => {
    const { client, calls } = clientAnswering([
      () => json({ ...allowed, consistency: "strong", freshForSeconds: 0 }),
    ]);
    await client.check(question, { strong: true }, 0);
    await client.check(question, { strong: true }, 1);
    expect(calls()).toBe(2);
  });

  it("keeps an organisation's answer and an enterprise's apart, which share a name", async () => {
    const { client, calls } = clientAnswering([() => json(allowed)]);
    await client.check({ ...question, org: "acme" }, {}, 0);
    await client.check({ ...question, enterprise: "acme" }, {}, 1);
    expect(calls()).toBe(2);
    await client.check({ ...question, enterprise: "acme" }, {}, 2);
    expect(calls()).toBe(2);
  });

  it("asks the listing at its own address with the cursor it was given, and never caches it", async () => {
    const seen: { url: string; body: unknown }[] = [];
    const page = {
      reason: "granted",
      authoritative: true,
      places: [],
      people: [{ subject: "s1", role: "viewer", decidedBy: "organisation" }],
      nextCursor: "abc",
      consistency: "bounded",
      freshForSeconds: 60,
    };
    const client = createIdentityClient({
      baseUrl: "https://sso.example.test",
      appSlug: "app",
      appSecret: "gpsso_secret",
      fetchImpl: (async (url: string, init: { body: string }) => {
        seen.push({ url, body: JSON.parse(init.body) });
        return json(page);
      }) as unknown as typeof fetch,
    });
    const asked = { permission: "app:matters.read", org: "acme", limit: 50, cursor: "xyz" };
    expect(await client.checkList(asked)).toEqual(page);
    await client.checkList(asked);
    expect(seen).toHaveLength(2);
    expect(seen[0]).toEqual({
      url: "https://sso.example.test/api/v1/apps/check/list",
      body: asked,
    });
  });

  it("refuses on a write path during an outage, and serves the held answer on a read path", async () => {
    const { client } = clientAnswering([
      () => json(allowed),
      () => {
        throw new TypeError("fetch failed");
      },
    ]);
    await client.check(question, {}, 0);
    await expect(client.check(question, {}, 120_000)).rejects.toBeDefined();
    const read = await client.checkForRead(question, 121_000);
    expect(read.from).toBe("grace");
    expect(read.answer.allowed).toBe(true);
  });
});
