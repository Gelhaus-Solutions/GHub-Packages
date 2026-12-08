import { X509Certificate, createPrivateKey, generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it } from "vitest";
import { b64uDecode, b64uEncode, sha256, utf8Decode, utf8Encode } from "./encoding";
import { MAX_JWS_BYTES } from "./jws";
import {
  assembleKeyStatement,
  keyStatementSigningInput,
  statementRoots,
  verifyKeyStatement,
  type KeyStatementReason,
  type ServerKeyStatement,
} from "./keys";
import vectors from "./vectors.keys.json";

interface Refused {
  name: string;
  reason: string;
  jws: string;
  instance?: string;
  after?: number;
}

const roots = statementRoots(vectors.root);
const ctx = { roots, instance: vectors.instance };
const expected: ServerKeyStatement = {
  instance: vectors.instance,
  seq: vectors.seq,
  iat: vectors.iat,
  keys: Object.fromEntries(
    Object.entries(vectors.keys).map(([kid, key]) => [kid, b64uDecode(key)!]),
  ),
};

describe("statementRoots", () => {
  it("takes a self-signed P-384 CA certificate and names it by its key", () => {
    expect(roots).toHaveLength(1);
    const spki = new X509Certificate(vectors.root).publicKey.export({
      type: "spki",
      format: "der",
    });
    expect(roots[0]!.id).toBe(b64uEncode(sha256(spki)));
    expect(roots[0]!.id).toBe(vectors.rootId);
  });

  it("reads a bundle of bytes and skips what is not a root", () => {
    const bundle = [
      "-----BEGIN CERTIFICATE-----\nbm90IGEgY2VydGlmaWNhdGU=\n-----END CERTIFICATE-----",
      vectors.root,
    ].join("\n");
    expect(statementRoots(utf8Encode(bundle)).map((r) => r.id)).toEqual([vectors.rootId]);
    expect(statementRoots("")).toEqual([]);
  });
});

describe("verifyKeyStatement", () => {
  it("accepts the statement gmint-ops signed", () => {
    expect(verifyKeyStatement(vectors.statement, ctx)).toEqual({ ok: true, value: expected });
    expect(verifyKeyStatement(vectors.statement, { ...ctx, after: vectors.seq - 1 }).ok).toBe(true);
  });

  it.each(vectors.refused as Refused[])("refuses $name", (r) => {
    expect(
      verifyKeyStatement(r.jws, {
        roots,
        instance: r.instance ?? vectors.instance,
        ...(r.after === undefined ? {} : { after: r.after }),
      }),
    ).toEqual({ ok: false, reason: r.reason as KeyStatementReason });
  });

  it("refuses everything without a root", () => {
    expect(verifyKeyStatement(vectors.statement, { ...ctx, roots: [] })).toEqual({
      ok: false,
      reason: "statement_unknown_root",
    });
  });

  it("refuses what is over the size cap, and junk, without throwing", () => {
    for (const jws of [`a.${"A".repeat(MAX_JWS_BYTES)}.b`, "", "..", "a.b.c", "{}.{}.{}"])
      expect(verifyKeyStatement(jws, ctx)).toEqual({ ok: false, reason: "statement_malformed" });
  });
});

describe("the signer's half", () => {
  it("builds the bytes gmint-ops signed, whatever order the keys come in", () => {
    const input = utf8Decode(
      keyStatementSigningInput(vectors.rootId, {
        ...expected,
        keys: Object.fromEntries(Object.entries(expected.keys).reverse()),
      }),
    );
    expect(input).toBe(vectors.statement.slice(0, vectors.statement.lastIndexOf(".")));
  });

  it("assembles a statement the verifier takes", () => {
    const k = generateKeyPairSync("ec", { namedCurve: "secp384r1" });
    const privateKey = createPrivateKey(k.privateKey.export({ type: "pkcs8", format: "pem" }));
    const root = { id: "r".repeat(43), key: k.publicKey };
    const input = keyStatementSigningInput(root.id, expected);
    const signature = sign("sha384", input, { key: privateKey, dsaEncoding: "ieee-p1363" });
    const jws = assembleKeyStatement(input, new Uint8Array(signature));
    expect(verifyKeyStatement(jws, { roots: [root], instance: expected.instance })).toEqual({
      ok: true,
      value: expected,
    });
  });

  it("refuses to build what no reader would take", () => {
    const key = new Uint8Array(32);
    const bad: ServerKeyStatement[] = [
      { ...expected, instance: "no spaces" },
      { ...expected, seq: 0 },
      { ...expected, iat: -1 },
      { ...expected, keys: {} },
      { ...expected, keys: { "gmint-resp-0": key } },
      { ...expected, keys: { "gmint-resp-1": key.subarray(1) } },
      {
        ...expected,
        keys: Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`gmint-resp-${n}`, key])),
      },
    ];
    for (const s of bad)
      expect(() => keyStatementSigningInput(vectors.rootId, s)).toThrow(TypeError);
    expect(() => keyStatementSigningInput("short", expected)).toThrow(TypeError);
    expect(() => assembleKeyStatement(new Uint8Array(1), new Uint8Array(64))).toThrow(TypeError);
  });
});
