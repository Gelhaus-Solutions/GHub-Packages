import { execFileSync } from "node:child_process";
import { createPrivateKey, generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { chmodSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TLSSocket } from "node:tls";
import {
  POLL_PATH,
  RENEW_PATH,
  SERVER_KEYS_CONTENT_TYPE,
  SERVER_KEYS_PATH,
  assembleKeyStatement,
  buildPollResponse,
  buildRenewResponse,
  buildResponse,
  channelBinding,
  ed25519PublicKey,
  keyStatementSigningInput,
  localSigner,
  rawPublicKey,
  statementRoots,
  utf8Decode,
  verifyPoll,
  verifyRenewRequest,
  verifyRequest,
  b64uEncode,
  type VerifiedRequest,
} from "@ghub/gmint-protocol";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GmintClient, type GmintClientOptions } from "./client";
import { GmintError } from "./errors";
import { ServerKeyPins, type ServerKeyPinsOptions } from "./server-keys";

function hasOpenssl(): boolean {
  try {
    execFileSync("openssl", ["version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

const dir = mkdtempSync(join(tmpdir(), "gmint-sdk-keys-"));
const f = (n: string) => join(dir, n);
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const ossl = (...args: string[]) => execFileSync("openssl", args, { stdio: "ignore" });
const ecKey = (name: string) => [
  "-newkey",
  "ec",
  "-pkeyopt",
  "ec_paramgen_curve:secp384r1",
  "-nodes",
  "-keyout",
  f(`${name}.key`),
];

const resp = [1, 2, 3].map(() => generateKeyPairSync("ed25519"));
const pub = (n: number) => rawPublicKey(resp[n - 1]!.publicKey);

describe.runIf(hasOpenssl())("server key statements", () => {
  /** A statement signed by the root in `<signer>.pem`. */
  const statement = (
    seq: number,
    versions: number[],
    { signer = "ca", instance = "test" } = {},
  ): string => {
    const root = statementRoots(readFileSync(f(`${signer}.pem`)))[0]!;
    const input = keyStatementSigningInput(root.id, {
      instance,
      seq,
      iat: 1_800_000_000,
      keys: Object.fromEntries(versions.map((n) => [`gmint-resp-${n}`, pub(n)])),
    });
    const key = createPrivateKey(readFileSync(f(`${signer}.key`)));
    const signature = sign("sha384", input, { key, dsaEncoding: "ieee-p1363" });
    return assembleKeyStatement(input, new Uint8Array(signature));
  };

  beforeAll(() => {
    for (const name of ["ca", "other"])
      ossl(
        "req",
        "-x509",
        ...ecKey(name),
        "-out",
        f(`${name}.pem`),
        "-days",
        "1",
        "-subj",
        "/CN=r",
      );
    for (const [name, ext] of [
      ["server", "subjectAltName=DNS:localhost,IP:127.0.0.1\n"],
      ["client", "extendedKeyUsage=clientAuth\n"],
    ] as const) {
      // The client's TLS key is Ed25519, the only kind a renewal's CSR takes.
      const key =
        name === "client"
          ? ["-newkey", "ed25519", "-nodes", "-keyout", f("client.key")]
          : ecKey(name);
      ossl("req", ...key, "-out", f(`${name}.csr`), "-subj", `/CN=${name}`);
      writeFileSync(f(`${name}.ext`), ext);
      ossl(
        "x509",
        "-req",
        "-in",
        f(`${name}.csr`),
        "-CA",
        f("ca.pem"),
        "-CAkey",
        f("ca.key"),
        "-CAcreateserial",
        "-out",
        f(`${name}.pem`),
        "-days",
        "1",
        "-extfile",
        f(`${name}.ext`),
      );
    }
    chmodSync(f("client.key"), 0o600);
  });

  describe("GmintClient following a rotation", () => {
    const clientSign = generateKeyPairSync("ed25519");
    let server: Server;
    let port = 0;
    /** The response key version GMint signs with, and the statement it serves. */
    let signing = 1;
    let served: string | null = null;
    let fetches = 0;
    let requests = 0;
    /** When set, a request is answered pending and kept for its poll. */
    let approval = false;
    let waiting: VerifiedRequest | null = null;
    let files = 0;

    beforeAll(async () => {
      server = createServer(
        {
          key: readFileSync(f("server.key")),
          cert: readFileSync(f("server.pem")),
          ca: readFileSync(f("ca.pem")),
          requestCert: true,
          rejectUnauthorized: true,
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
            if (req.method === "GET" && req.url === SERVER_KEYS_PATH) {
              fetches++;
              return served === null
                ? reply(404, "application/json", '{"code":"unavailable"}')
                : reply(200, SERVER_KEYS_CONTENT_TYPE, served);
            }
            const cb = channelBinding(req.socket as TLSSocket)!;
            const body = utf8Decode(new Uint8Array(Buffer.concat(chunks)))!;
            const signer = localSigner(`gmint-resp-${signing}`, resp[signing - 1]!.privateKey);
            const ctx = {
              resolveKey: () => ({ key: clientSign.publicKey, owner: "gmint://test/client" }),
              aud: "gmint:test",
              htu: `https://localhost:${port}${req.url}`,
              cb,
            };
            if (req.url === RENEW_PATH) {
              const r = verifyRenewRequest(body, ctx);
              if (!r.ok) return reply(403, "application/json", '{"code":"denied"}');
              const jws = await buildRenewResponse({
                signer,
                request: r.value,
                status: "refused",
                code: "denied",
              });
              return reply(200, "application/gmint-renew-res+jws", jws);
            }
            if (req.url === POLL_PATH) {
              const poll = verifyPoll(body, ctx);
              if (!poll.ok || !waiting) return reply(403, "application/json", '{"code":"denied"}');
              const jws = await buildPollResponse({
                signer,
                request: waiting,
                cb,
                status: "issued",
                issued: {
                  credential: "ghs_approved",
                  expires_at: "2099-01-01T00:00:00Z",
                  scope: waiting.payload.req.scope,
                },
              });
              return reply(200, "application/gmint-res+jws", jws);
            }
            requests++;
            const v = verifyRequest(body, ctx);
            if (!v.ok) return reply(403, "application/json", '{"code":"denied"}');
            if (approval) {
              waiting = v.value;
              const pending = await buildResponse({
                signer,
                request: v.value,
                status: "pending",
                requestId: b64uEncode(new Uint8Array(16)),
              });
              return reply(200, "application/gmint-res+jws", pending);
            }
            const jws = await buildResponse({
              signer,
              request: v.value,
              status: "issued",
              issued: {
                credential: `ghs_rotated${requests}`,
                expires_at: "2099-01-01T00:00:00Z",
                scope: v.value.payload.req.scope,
              },
            });
            reply(200, "application/gmint-res+jws", jws);
          });
        },
      );
      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      port = (server.address() as { port: number }).port;
    });

    afterAll(() => server?.close());

    beforeEach(() => {
      signing = 1;
      served = null;
      fetches = 0;
      approval = false;
      waiting = null;
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    const freshFile = () => f(`server-keys-${++files}.jws`);

    const client = (over: Partial<GmintClientOptions> = {}) =>
      new GmintClient({
        url: `https://localhost:${port}`,
        instance: "test",
        clientId: "gmint://test/client",
        signingKey: { kid: "c1", key: clientSign.privateKey },
        tls: { certFile: f("client.pem"), keyFile: f("client.key"), caFile: f("ca.pem") },
        serverKeys: { "gmint-resp-1": b64uEncode(pub(1)) },
        sequenceFile: f("seq"),
        autoRenew: false,
        ...over,
      });

    const ask = {
      grant: "g",
      installationId: 1,
      repositoryIds: [2],
      permissions: { contents: "read" as const },
    };

    const untrusted = { code: "untrusted", message: expect.stringContaining("unknown_key") };

    it("adopts the statement for an unknown key and returns that very answer's token", async () => {
      const file = freshFile();
      writeFileSync(file, `${statement(1, [1])}\n`);
      signing = 2;
      served = statement(2, [1, 2]);
      const adopted: [string[], number][] = [];
      const c = client({
        serverKeysFile: file,
        onServerKeys: (kids, seq) => adopted.push([kids, seq]),
      });
      const before = requests;
      const token = await c.getToken(ask);
      expect(token.reveal()).toBe(`ghs_rotated${requests}`);
      expect(requests - before).toBe(1);
      expect(fetches).toBe(1);
      expect(adopted).toEqual([
        [["gmint-resp-1"], 1],
        [["gmint-resp-1", "gmint-resp-2"], 2],
      ]);
      expect(readFileSync(file, "utf8")).toBe(`${served}\n`);
      expect(statSync(file).mode & 0o777).toBe(0o600);
    });

    it("follows a renewal's answer the same way", async () => {
      signing = 2;
      served = statement(1, [2]);
      await expect(client().renewCertificate()).rejects.toMatchObject({ code: "denied" });
      expect(fetches).toBe(1);
    });

    it.each([
      ["a held statement file", true, 1],
      ["no statement file", false, 2],
    ])(
      "follows a rotation that happens while a request waits for approval, with %s",
      async (_name, held, looks) => {
        const file = freshFile();
        if (held) writeFileSync(file, `${statement(1, [1])}\n`);
        approval = true;
        served = statement(1, [1]);
        const token = await client(held ? { serverKeysFile: file } : {}).getToken(ask, {
          approvalPollMs: 10,
          onApprovalPending: () => {
            signing = 2;
            served = statement(2, [2]);
          },
        });
        expect(token.reveal()).toBe("ghs_approved");
        expect(fetches).toBe(looks);
      },
    );

    it.each([
      ["another root", () => statement(1, [2], { signer: "other" }), "statement_unknown_root"],
      [
        "another instance",
        () => statement(1, [2], { instance: "staging" }),
        "statement_wrong_instance",
      ],
      ["garbage", () => "not.a.statement", "statement_malformed"],
    ])("stays untrusting for a statement from %s, and says so", async (_name, make, reason) => {
      signing = 2;
      served = make();
      const errors: GmintError[] = [];
      const file = freshFile();
      const c = client({ serverKeysFile: file, onRenewError: (e) => errors.push(e) });
      await expect(c.getToken(ask)).rejects.toMatchObject(untrusted);
      // Once before the request, once for the unknown key.
      expect(errors.map((e) => e.message)).toEqual([
        expect.stringContaining(reason),
        expect.stringContaining(reason),
      ]);
      expect(() => statSync(file)).toThrow();
      // The configured key still works.
      signing = 1;
      await expect(c.getToken(ask)).resolves.toBeDefined();
    });

    it("never goes back to an older statement", async () => {
      const file = freshFile();
      const newest = `${statement(5, [2])}\n`;
      writeFileSync(file, newest);
      served = statement(4, [1, 3]);
      signing = 3;
      const errors: GmintError[] = [];
      const c = client({ serverKeysFile: file, onRenewError: (e) => errors.push(e) });
      await expect(c.getToken(ask)).rejects.toMatchObject(untrusted);
      expect(fetches).toBe(1);
      expect(errors).toEqual([]);
      expect(readFileSync(file, "utf8")).toBe(newest);
      signing = 2;
      await expect(c.getToken(ask)).resolves.toBeDefined();
    });

    it.each([
      ["a request", (c: GmintClient) => c.getToken(ask)],
      ["a renewal", (c: GmintClient) => c.renewCertificate()],
    ])(
      "asks for the statement before %s and refuses a configured key it retired",
      async (name, first) => {
        served = statement(1, [2]);
        const before = requests;
        const c = client();
        await expect(first(c)).rejects.toMatchObject(untrusted);
        // The look before it, and the one for the retired key the answer was signed by.
        expect(fetches).toBe(2);
        signing = 2;
        await expect(c.getToken(ask)).resolves.toBeDefined();
        expect(fetches).toBe(2);
        expect(requests - before).toBe(name === "a request" ? 2 : 1);
      },
    );

    it("asks no server for a statement it already holds", async () => {
      const file = freshFile();
      writeFileSync(file, `${statement(1, [1])}\n`);
      await expect(client({ serverKeysFile: file }).getToken(ask)).resolves.toBeDefined();
      expect(fetches).toBe(0);
    });

    it("retires a configured key the statement leaves out", async () => {
      signing = 2;
      served = statement(1, [2]);
      const c = client();
      await c.getToken(ask);
      signing = 1;
      await expect(c.getToken(ask)).rejects.toMatchObject(untrusted);
    });

    it("keeps the retirement over a restart, from the saved statement alone", async () => {
      const file = freshFile();
      signing = 2;
      served = statement(1, [2]);
      await client({ serverKeysFile: file }).getToken(ask);
      served = null;
      fetches = 0;
      const again = client({ serverKeysFile: file });
      await expect(again.getToken(ask)).resolves.toBeDefined();
      expect(fetches).toBe(0);
      signing = 1;
      await expect(again.getToken(ask)).rejects.toMatchObject(untrusted);
    });

    it("ignores a saved statement that was tampered with", async () => {
      const file = freshFile();
      const [h, , s] = statement(1, [2]).split(".");
      const [, p] = statement(9, [3]).split(".");
      writeFileSync(file, `${h}.${p}.${s}\n`);
      const errors: GmintError[] = [];
      const c = client({ serverKeysFile: file, onRenewError: (e) => errors.push(e) });
      expect(errors.map((e) => e.message)).toEqual([
        expect.stringContaining("statement_bad_signature"),
      ]);
      await expect(c.getToken(ask)).resolves.toBeDefined();
      signing = 3;
      await expect(c.getToken(ask)).rejects.toMatchObject(untrusted);
    });

    it("fetches at most once a minute, also when there is no statement", async () => {
      signing = 2;
      const errors: GmintError[] = [];
      const c = client({ onRenewError: (e) => errors.push(e) });
      await expect(c.getToken(ask)).rejects.toMatchObject(untrusted);
      // The look before the request, and the one for the unknown key.
      expect(fetches).toBe(2);
      served = statement(1, [2]);
      await expect(c.getToken(ask)).rejects.toMatchObject(untrusted);
      expect(fetches).toBe(2);
      expect(errors).toEqual([]);
      const later = Date.now() + 61_000;
      vi.spyOn(Date, "now").mockReturnValue(later);
      await expect(c.getToken(ask)).resolves.toBeDefined();
      expect(fetches).toBe(3);
    });

    it("shares one fetch between answers that arrive together", async () => {
      signing = 2;
      served = statement(1, [2]);
      const c = client();
      const tokens = await Promise.all([c.getToken(ask), c.getToken(ask), c.getToken(ask)]);
      expect(tokens).toHaveLength(3);
      expect(fetches).toBe(1);
    });

    it("looks on the hourly timer even when it renews no certificate", async () => {
      served = statement(1, [2]);
      vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
      const adopted: number[] = [];
      const c = client({ onServerKeys: (_kids, seq) => adopted.push(seq) });
      await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
      await vi.waitFor(() => expect(adopted).toEqual([1]));
      c.close();
    });
  });

  describe("ServerKeyPins", () => {
    const hour = 60 * 60 * 1000;
    const pins = (over: Partial<ServerKeyPinsOptions>) =>
      new ServerKeyPins({
        configured: new Map([["gmint-resp-1", ed25519PublicKey(pub(1))]]),
        ca: readFileSync(f("ca.pem")),
        instance: "test",
        fetch: async () => null,
        ...over,
      });

    afterEach(() => vi.restoreAllMocks());

    it("looks again after a day, and after a minute when the look failed", async () => {
      let now = 1_000_000;
      vi.spyOn(Date, "now").mockImplementation(() => now);
      let fail = true;
      const fetch = vi.fn(async () => {
        if (fail) throw new Error("connection refused");
        return null;
      });
      const errors: GmintError[] = [];
      const p = pins({ fetch, onError: (e) => errors.push(e) });
      await p.refreshIfDue();
      await p.refreshIfDue();
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(errors).toMatchObject([{ code: "transport" }]);
      fail = false;
      now += hour;
      await p.refreshIfDue();
      expect(fetch).toHaveBeenCalledTimes(2);
      now += 23 * hour;
      await p.refreshIfDue();
      expect(fetch).toHaveBeenCalledTimes(2);
      now += hour;
      await p.refreshIfDue();
      expect(fetch).toHaveBeenCalledTimes(3);
    });

    it("asks a listener that serves no statement once a day before requests", async () => {
      let now = 1_000_000;
      vi.spyOn(Date, "now").mockImplementation(() => now);
      const fetch = vi.fn(async () => null);
      const p = pins({ fetch });
      await p.ready();
      now += 61_000;
      await p.ready();
      expect(fetch).toHaveBeenCalledTimes(1);
      now += 24 * hour;
      await p.ready();
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    it("looks for an unknown key also within a minute of the look before a request", async () => {
      let now = 1_000_000;
      vi.spyOn(Date, "now").mockImplementation(() => now);
      const fetch = vi.fn(async () => {
        throw new Error("connection refused");
      });
      const p = pins({ fetch });
      await p.ready();
      await p.learn();
      expect(fetch).toHaveBeenCalledTimes(2);
      // Each kind still waits a minute: the look before a request after any fetch.
      await p.learn();
      await p.ready();
      await p.refreshIfDue();
      expect(fetch).toHaveBeenCalledTimes(2);
      now += 61_000;
      await p.ready();
      await p.learn();
      expect(fetch).toHaveBeenCalledTimes(4);
    });

    it("looks again for an unknown key that came while an earlier look was out", async () => {
      const answers = [statement(1, [1]), statement(2, [1, 2])];
      let release = () => {};
      const fetch = vi.fn(async () => {
        const answer = answers.shift()!;
        if (answers.length > 0) await new Promise<void>((resolve) => (release = resolve));
        return answer;
      });
      const p = pins({ fetch });
      const before = p.ready();
      const unknown = [p.learn(), p.learn()];
      release();
      await Promise.all([before, ...unknown]);
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(p.get("gmint-resp-2")).toBeDefined();
    });

    it("takes up a newer statement another process saved, and does not write over it", async () => {
      const file = f("shared.jws");
      const p = pins({ file, fetch: async () => statement(2, [2]) });
      const newer = statement(3, [3]);
      const fetch = async () => {
        writeFileSync(file, `${newer}\n`);
        return statement(2, [2]);
      };
      const racing = pins({ file, fetch });
      await racing.learn();
      expect(readFileSync(file, "utf8")).toBe(`${newer}\n`);
      await p.learn();
      expect(p.get("gmint-resp-3")).toBeDefined();
      expect(p.get("gmint-resp-2")).toBeUndefined();
    });

    it("never fetches without a root that could sign", async () => {
      const fetch = vi.fn(async () => null);
      const p = pins({ ca: new Uint8Array(), fetch });
      expect(p.followsRotations).toBe(false);
      await p.learn();
      await p.refreshIfDue();
      expect(fetch).not.toHaveBeenCalled();
      expect((p.get("gmint-resp-1") as KeyObject).asymmetricKeyType).toBe("ed25519");
    });
  });
});
