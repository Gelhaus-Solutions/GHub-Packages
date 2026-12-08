/** `subjectFacts`: the read for somebody with no session. */

import { describe, expect, it } from "vitest";
import { createIdentityClient } from "./client";
import { IdentityError } from "./types";

function clientAnswering(status: number, body: unknown) {
  const calls: { url: string; method: string | undefined }[] = [];
  const client = createIdentityClient({
    baseUrl: "https://identity.example.test",
    appSlug: "advisory",
    appSecret: "gpsso_a-secret-that-looks-like-one",
    fetchImpl: (url, init) => {
      calls.push({ url: String(url), method: init?.method });
      return Promise.resolve(new Response(JSON.stringify(body), { status }));
    },
  });
  return { client, calls };
}

describe("subjectFacts", () => {
  it("asks about the subject, and asks again every time", async () => {
    const answer = { active: true, subject: "a/subject", revalidateWithin: 60 };
    const { client, calls } = clientAnswering(200, answer);

    expect(await client.subjectFacts("a/subject")).toEqual(answer);
    await client.subjectFacts("a/subject");

    expect(calls).toHaveLength(2);
    expect(calls[0]).toEqual({
      url: "https://identity.example.test/api/v1/apps/subjects/a%2Fsubject",
      method: "GET",
    });
  });

  it("throws on a subject this application does not hold, rather than answering inactive", async () => {
    const { client } = clientAnswering(404, { message: "this application holds no such subject" });

    const failure = await client.subjectFacts("nobody").catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(IdentityError);
    expect(failure).toMatchObject({ status: 404 });
  });
});
