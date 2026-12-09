import { execFileSync } from "node:child_process";
import { createPrivateKey, generateKeyPairSync, sign } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer as createHttpServer, type Server as HttpServer } from "node:http";
import { createServer, type Server } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TLSSocket } from "node:tls";
import {
  SERVER_KEYS_CONTENT_TYPE,
  SERVER_KEYS_PATH,
  assembleKeyStatement,
  b64uDecode,
  b64uEncode,
  buildResponse,
  channelBinding,
  keyStatementSigningInput,
  localSigner,
  rawPublicKey,
  sha256,
  statementRoots,
  utf8Encode,
  type Code,
  type GithubScope,
  type VerifiedRequest,
} from "@ghub/gmint-protocol";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GmintError } from "./errors";
import { GmintOidcClient, githubActionsIdToken, type GmintOidcClientOptions } from "./oidc";
import { revokeToken } from "./token";

function hasOpenssl(): boolean {
  try {
    execFileSync("openssl", ["version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

const dir = mkdtempSync(join(tmpdir(), "gmint-sdk-oidc-"));
const f = (n: string) => join(dir, n);
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const ask = {
  grant: "ci",
  installationId: 1,
  repositoryIds: [3, 2],
  permissions: { contents: "read" as const },
};

interface Sent {
  v: number;
  token: string;
  enc: string;
  req: { provider: "github"; grant: string; scope: GithubScope };
}

describe.runIf(hasOpenssl())("GmintOidcClient against a stand-in for the OIDC listener", () => {
  const current = generateKeyPairSync("ed25519");
  const rotated = generateKeyPairSync("ed25519");
  const rogue = generateKeyPairSync("ed25519");
  let server: Server;
  let github: HttpServer;
  let port = 0;
  let githubPort = 0;
  let mode: "issue" | "rogue" | "rotated" | "other-bytes" | "wider" | "unsigned" | Code = "issue";
  let statement: string | null = null;
  /** What the first look for a statement is answered with, when not `statement`. */
  let firstLook: string | 500 | undefined;
  let looks = 0;
  let githubStatus = 204;
  const sent: Sent[] = [];
  const types: string[] = [];
  const audiences: string[] = [];
  const revoked: string[] = [];

  beforeAll(async () => {
    const ossl = (...args: string[]) => execFileSync("openssl", args, { stdio: "ignore" });
    const key = (name: string) => [
      "-newkey",
      "ec",
      "-pkeyopt",
      "ec_paramgen_curve:secp384r1",
      "-nodes",
      "-keyout",
      f(`${name}.key`),
    ];
    ossl("req", "-x509", ...key("ca"), "-out", f("ca.pem"), "-days", "1", "-subj", "/CN=root");
    ossl("req", ...key("server"), "-out", f("server.csr"), "-subj", "/CN=localhost");
    writeFileSync(f("server.ext"), "subjectAltName=DNS:localhost\n");
    ossl(
      "x509",
      "-req",
      "-in",
      f("server.csr"),
      "-CA",
      f("ca.pem"),
      "-CAkey",
      f("ca.key"),
      "-CAcreateserial",
      "-out",
      f("server.pem"),
      "-days",
      "1",
      "-extfile",
      f("server.ext"),
    );

    server = createServer(
      {
        key: readFileSync(f("server.key")),
        cert: readFileSync(f("server.pem")),
        minVersion: "TLSv1.3",
      },
      (req, res) => {
        const chunks: Buffer[] = [];
        req.on("data", (c: Buffer) => chunks.push(c));
        req.on("end", async () => {
          const reply = (status: number, type: string, body: string) => {
            res.writeHead(status, {
              "content-type": type,
              "content-length": Buffer.byteLength(body),
            });
            res.end(body);
          };
          if (req.url === SERVER_KEYS_PATH) {
            const served = ++looks === 1 && firstLook !== undefined ? firstLook : statement;
            if (served === 500) return reply(500, "application/json", "{}");
            return served
              ? reply(200, SERVER_KEYS_CONTENT_TYPE, served)
              : reply(404, "application/json", "{}");
          }
          const body = Buffer.concat(chunks).toString("utf8");
          const asked = JSON.parse(body) as Sent;
          sent.push(asked);
          types.push(String(req.headers["content-type"]));
          if (mode === "unsigned")
            return reply(503, "application/json", JSON.stringify({ code: "unavailable" }));
          const request = {
            payload: {
              enc: asked.enc,
              req: asked.req,
              cb: b64uEncode(channelBinding(req.socket as TLSSocket)!),
            },
            kid: "github-oidc",
            reqHash: sha256(utf8Encode(mode === "other-bytes" ? `${body} ` : body)),
          } as VerifiedRequest;
          const signer =
            mode === "rotated"
              ? localSigner("gmint-resp-2", rotated.privateKey)
              : localSigner("gmint-resp-1", (mode === "rogue" ? rogue : current).privateKey);
          const issues = ["issue", "rogue", "rotated", "other-bytes", "wider"].includes(mode);
          const jws = issues
            ? await buildResponse({
                signer,
                request,
                status: "issued",
                issued: {
                  credential: `ghs_job${sent.length}`,
                  expires_at: "2099-01-01T00:00:00Z",
                  scope:
                    mode === "wider"
                      ? { ...asked.req.scope, permissions: { contents: "write" } }
                      : asked.req.scope,
                },
              })
            : await buildResponse({
                signer,
                request,
                status: "refused",
                code: mode as Exclude<Code, "approval_required">,
              });
          reply(200, "application/gmint-res+jws", jws);
        });
      },
    );
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = (server.address() as { port: number }).port;
    github = createHttpServer((req, res) => {
      revoked.push(String(req.headers.authorization));
      res.writeHead(githubStatus).end();
    });
    await new Promise<void>((resolve) => github.listen(0, "127.0.0.1", resolve));
    githubPort = (github.address() as { port: number }).port;
  });

  afterAll(() => {
    server?.close();
    github?.close();
  });

  beforeEach(() => {
    mode = "issue";
    statement = null;
    firstLook = undefined;
    looks = 0;
    githubStatus = 204;
    sent.length = types.length = audiences.length = revoked.length = 0;
  });

  const client = (over: Partial<GmintOidcClientOptions> = {}) =>
    new GmintOidcClient({
      url: `https://localhost:${port}`,
      instance: "test",
      ca: readFileSync(f("ca.pem"), "utf8"),
      serverKeys: { "gmint-resp-1": b64uEncode(rawPublicKey(current.publicKey)) },
      idToken: async (audience) => {
        audiences.push(audience);
        return `jwt-${audiences.length}`;
      },
      githubApi: `http://127.0.0.1:${githubPort}`,
      attempts: 2,
      ...over,
    });

  const code = (c: Partial<GmintError>) => expect.objectContaining(c) as unknown as Error;

  it("sends the job's token with the answer key's hash as its audience", async () => {
    const token = await client().getToken(ask);
    expect(token.reveal()).toBe("ghs_job1");
    expect(String(token)).toBe("[GmintToken redacted]");
    expect(types).toEqual(["application/json"]);
    expect(Object.keys(sent[0]!)).toEqual(["v", "token", "enc", "req"]);
    expect(sent[0]!.token).toBe("jwt-1");
    expect(sent[0]!.req).toEqual({
      provider: "github",
      grant: "ci",
      scope: { installation_id: 1, repository_ids: [2, 3], permissions: { contents: "read" } },
    });
    expect(audiences).toEqual([`gmint:test:${b64uEncode(sha256(b64uDecode(sent[0]!.enc)!))}`]);
    await token.revoke();
    expect(revoked).toEqual(["token ghs_job1"]);
  });

  it("tries again with a new key and a new token", async () => {
    mode = "unsigned";
    await expect(client().getToken(ask)).rejects.toThrow(code({ code: "unavailable" }));
    expect(sent.map((s) => s.token)).toEqual(["jwt-1", "jwt-2"]);
    expect(sent[0]!.enc).not.toBe(sent[1]!.enc);
    expect(new Set(audiences).size).toBe(2);
  });

  it("does not try a refusal again", async () => {
    mode = "denied";
    await expect(client().getToken(ask)).rejects.toThrow(code({ code: "denied" }));
    expect(sent).toHaveLength(1);
  });

  it.each([
    ["rogue", "response_bad_signature"],
    ["other-bytes", "response_wrong_request"],
    ["wider", "response_scope_exceeded"],
    ["rotated", "response_unknown_key"],
  ] as const)("refuses a %s answer as untrusted", async (m, reason) => {
    mode = m;
    await expect(client().getToken(ask)).rejects.toThrow(`gmint: untrusted: ${reason}`);
    expect(sent).toHaveLength(1);
  });

  /** A statement by the root of the current key, the rotated one, or both. */
  const signedStatement = (seq: number, which: ("current" | "rotated")[]) => {
    const root = statementRoots(readFileSync(f("ca.pem")))[0]!;
    const input = keyStatementSigningInput(root.id, {
      instance: "test",
      seq,
      iat: 1_800_000_000,
      keys: Object.fromEntries(
        which.map((k) =>
          k === "current"
            ? ["gmint-resp-1", rawPublicKey(current.publicKey)]
            : ["gmint-resp-2", rawPublicKey(rotated.publicKey)],
        ),
      ),
    });
    const signature = sign("sha384", input, {
      key: createPrivateKey(readFileSync(f("ca.key"))),
      dsaEncoding: "ieee-p1363",
    });
    return assembleKeyStatement(input, new Uint8Array(signature));
  };
  const rotatedOnly = () => signedStatement(1, ["rotated"]);

  it("follows a key rotation by the statement the root signed", async () => {
    mode = "rotated";
    statement = rotatedOnly();
    const token = await client().getToken(ask);
    expect(token.reveal()).toBe("ghs_job1");
  });

  it.each([
    ["failed", 500 as const],
    ["found only the configured key", "seq1-current" as const],
  ])(
    "follows a rotation the look before the request missed, because it %s",
    async (_name, first) => {
      mode = "rotated";
      firstLook = first === 500 ? 500 : signedStatement(1, ["current"]);
      statement = signedStatement(2, ["current", "rotated"]);
      const token = await client().getToken(ask);
      expect(token.reveal()).toBe("ghs_job1");
      expect(sent).toHaveLength(1);
      expect(looks).toBe(2);
    },
  );

  it("refuses a configured key the statement retired, from the first answer", async () => {
    statement = rotatedOnly();
    await expect(client().getToken(ask)).rejects.toThrow("gmint: untrusted: response_unknown_key");
    expect(sent).toHaveLength(1);
  });

  it("refuses a server the root did not certify", async () => {
    const other = f("other.pem");
    execFileSync(
      "openssl",
      [
        "req",
        "-x509",
        "-newkey",
        "ed25519",
        "-nodes",
        "-keyout",
        f("other.key"),
        "-out",
        other,
        "-days",
        "1",
        "-subj",
        "/CN=other",
      ],
      { stdio: "ignore" },
    );
    vi.stubEnv("NODE_TLS_REJECT_UNAUTHORIZED", "0");
    try {
      await expect(
        client({ ca: readFileSync(other, "utf8"), attempts: 1 }).getToken(ask),
      ).rejects.toThrow(code({ code: "transport" }));
    } finally {
      vi.unstubAllEnvs();
    }
    expect(sent).toHaveLength(0);
  });

  it("needs a root certificate, never falling back to the public ones", () => {
    expect(() => client({ ca: "" })).toThrow(/root certificate/);
    expect(() => client({ ca: undefined })).toThrow(/root certificate/);
  });

  it("revokes a bare token string, and says when GitHub did not", async () => {
    const api = `http://127.0.0.1:${githubPort}`;
    await revokeToken("ghs_a", api);
    githubStatus = 401;
    await revokeToken("ghs_a", api);
    githubStatus = 500;
    await expect(revokeToken("ghs_a", api)).rejects.toThrow(code({ code: "provider_error" }));
    expect(revoked).toEqual(["token ghs_a", "token ghs_a", "token ghs_a"]);
  });
});

describe("githubActionsIdToken", () => {
  const env = {
    ACTIONS_ID_TOKEN_REQUEST_URL: "https://pipelines.example/token?api-version=2.0",
    ACTIONS_ID_TOKEN_REQUEST_TOKEN: "runner-bearer",
  };
  let status = 200;
  const asked: { url: string; authorization: string }[] = [];

  beforeEach(() => {
    status = 200;
    asked.length = 0;
    vi.stubGlobal("fetch", async (url: URL, init: { headers: Record<string, string> }) => {
      asked.push({ url: url.href, authorization: init.headers.authorization! });
      return new Response(JSON.stringify({ value: "the-jwt" }), { status });
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("asks the runner for a token for the audience", async () => {
    await expect(githubActionsIdToken("gmint:test:abc", env)).resolves.toBe("the-jwt");
    expect(asked).toEqual([
      {
        url: "https://pipelines.example/token?api-version=2.0&audience=gmint%3Atest%3Aabc",
        authorization: "bearer runner-bearer",
      },
    ]);
  });

  it("names the missing job permission", async () => {
    await expect(githubActionsIdToken("a", {})).rejects.toThrow(/id-token: write/);
    expect(asked).toHaveLength(0);
  });

  it("sends the runner's bearer over https only", async () => {
    const http = { ...env, ACTIONS_ID_TOKEN_REQUEST_URL: "http://pipelines.example/token" };
    await expect(githubActionsIdToken("a", http)).rejects.toThrow(/not https/);
    expect(asked).toHaveLength(0);
  });

  it.each([
    [500, "transport"],
    [403, "denied"],
  ])("reads HTTP %i as %s, without the answer", async (s, c) => {
    status = s;
    await expect(githubActionsIdToken("a", env)).rejects.toThrow(
      `gmint: ${c}: GitHub refused the OIDC token: HTTP ${s}`,
    );
  });
});
