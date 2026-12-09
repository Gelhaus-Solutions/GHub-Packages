// The release gate against a real repository, signed with throwaway keys.
// Run: node --test .github/scripts/release-gate.test.mjs

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const GATE = fileURLToPath(new URL("./release-gate.mjs", import.meta.url));
const PRINCIPAL = "egelhaus@ennogelhaus.de";

let root;
let env;

function run(cwd, cmd, args, extraEnv = {}) {
  return execFileSync(cmd, args, {
    cwd,
    encoding: "utf8",
    env: { ...env, ...extraEnv },
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function key(name) {
  const file = join(root, "keys", name);
  run(root, "ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-C", name, "-f", file]);
  return { file, pub: readFileSync(`${file}.pub`, "utf8").trim() };
}

function signers(...keys) {
  return keys.map((k) => `${PRINCIPAL} namespaces="git" ${k.pub}`).join("\n") + "\n";
}

/** A repository with main, an `origin/main` ref, and Enno's key in the signers file. */
function repo(enno) {
  const dir = mkdtempSync(join(root, "repo-"));
  const g = (...args) => run(dir, "git", args);
  g("init", "-q", "-b", "main");
  g("config", "gpg.format", "ssh");
  mkdirSync(join(dir, ".github"));
  writeFileSync(join(dir, ".github", "release-signers"), signers(enno));
  g("add", ".");
  g("commit", "-q", "-m", "first");
  g("update-ref", "refs/remotes/origin/main", "HEAD");
  return { dir, g };
}

function commit(r, message, signingKey) {
  writeFileSync(join(r.dir, "file"), message);
  r.g("add", ".");
  if (signingKey) {
    r.g("-c", `user.signingkey=${signingKey.file}`, "commit", "-q", "-S", "-m", message);
  } else {
    r.g("commit", "-q", "-m", message);
  }
  return r.g("rev-parse", "HEAD");
}

function annotated(r, name, signingKey, target = "HEAD") {
  if (signingKey) {
    r.g("-c", `user.signingkey=${signingKey.file}`, "tag", "-s", "-m", name, name, target);
  } else {
    r.g("tag", "-a", "-m", name, name, target);
  }
}

function gate(r, ref, sha) {
  try {
    const out = run(r.dir, process.execPath, [GATE], { GITHUB_REF: ref, GITHUB_SHA: sha });
    return { ok: true, out };
  } catch (error) {
    return { ok: false, out: String(error.stderr) };
  }
}

let enno;
let other;

before(() => {
  root = mkdtempSync(join(tmpdir(), "release-gate-test-"));
  mkdirSync(join(root, "keys"));
  // Nothing of the developer's own git or SSH setup: no signing key that
  // would ask for a touch, no agent, no hooks.
  env = {
    PATH: process.env.PATH,
    HOME: root,
    GIT_CONFIG_GLOBAL: join(root, "gitconfig"),
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "Test",
    GIT_AUTHOR_EMAIL: PRINCIPAL,
    GIT_COMMITTER_NAME: "Test",
    GIT_COMMITTER_EMAIL: PRINCIPAL,
  };
  writeFileSync(env.GIT_CONFIG_GLOBAL, "");
  enno = key("enno");
  other = key("other");
});

after(() => rmSync(root, { recursive: true, force: true }));

test("a signed tag on main publishes", () => {
  const r = repo(enno);
  const sha = commit(r, "release", null);
  r.g("update-ref", "refs/remotes/origin/main", sha);
  annotated(r, "v1.0.0", enno);
  const result = gate(r, "refs/tags/v1.0.0", sha);
  assert.equal(result.ok, true, result.out);
  assert.match(result.out, /tag signed/);
});

test("a lightweight tag on a signed commit on main is refused", () => {
  const r = repo(enno);
  const sha = commit(r, "release", enno);
  r.g("update-ref", "refs/remotes/origin/main", sha);
  r.g("tag", "v1.0.0");
  const result = gate(r, "refs/tags/v1.0.0", sha);
  assert.equal(result.ok, false);
  assert.match(result.out, /Release refused::v1\.0\.0 is a lightweight tag/);
});

test("an unsigned tag on a signed commit on main is refused", () => {
  const r = repo(enno);
  const sha = commit(r, "release", enno);
  r.g("update-ref", "refs/remotes/origin/main", sha);
  annotated(r, "v1.0.0", null);
  const result = gate(r, "refs/tags/v1.0.0", sha);
  assert.equal(result.ok, false);
  assert.match(result.out, /Release refused::v1\.0\.0 carries no signature/);
});

test("a tag signed by another key on a signed commit on main is refused", () => {
  const r = repo(enno);
  const sha = commit(r, "release", enno);
  r.g("update-ref", "refs/remotes/origin/main", sha);
  annotated(r, "v1.0.0", other);
  const result = gate(r, "refs/tags/v1.0.0", sha);
  assert.equal(result.ok, false);
  assert.match(result.out, /carries no signature/);
});

test("Enno's signed tag moved to a later commit as a lightweight tag is refused", () => {
  const r = repo(enno);
  const first = commit(r, "one", enno);
  annotated(r, "v1.0.0", enno);
  const second = commit(r, "two", enno);
  r.g("update-ref", "refs/remotes/origin/main", second);
  r.g("tag", "-d", "v1.0.0");
  r.g("tag", "v1.0.0", second);
  assert.notEqual(first, second);
  const result = gate(r, "refs/tags/v1.0.0", second);
  assert.equal(result.ok, false);
  assert.match(result.out, /lightweight tag/);
});

test("an unsigned tag wrapping Enno's signed tag is refused", () => {
  const r = repo(enno);
  const sha = commit(r, "release", enno);
  r.g("update-ref", "refs/remotes/origin/main", sha);
  annotated(r, "v1.0.0", enno);
  r.g("tag", "-a", "-m", "outer", "v2.0.0", "v1.0.0");
  const result = gate(r, "refs/tags/v2.0.0", sha);
  assert.equal(result.ok, false);
  assert.match(result.out, /v2\.0\.0 carries no signature/);
});

test("an unsigned tag on an unsigned commit is refused", () => {
  const r = repo(enno);
  const sha = commit(r, "release", null);
  r.g("update-ref", "refs/remotes/origin/main", sha);
  annotated(r, "v1.0.0", null);
  const result = gate(r, "refs/tags/v1.0.0", sha);
  assert.equal(result.ok, false);
  assert.match(result.out, /Release refused::v1\.0\.0 carries no signature/);
});

test("a tag signed by another key is refused", () => {
  const r = repo(enno);
  const sha = commit(r, "release", other);
  r.g("update-ref", "refs/remotes/origin/main", sha);
  annotated(r, "v1.0.0", other);
  assert.equal(gate(r, "refs/tags/v1.0.0", sha).ok, false);
});

test("a signed tag on a commit that is not on main is refused", () => {
  const r = repo(enno);
  r.g("switch", "-q", "-c", "side");
  const sha = commit(r, "side", enno);
  annotated(r, "v1.0.0", enno);
  const result = gate(r, "refs/tags/v1.0.0", sha);
  assert.equal(result.ok, false);
  assert.match(result.out, /not on main/);
});

test("the signers on main decide, so a key removed there stops verifying older tags", () => {
  const r = repo(enno);
  writeFileSync(join(r.dir, ".github", "release-signers"), signers(enno, other));
  const sha = commit(r, "add a key", null);
  r.g("update-ref", "refs/remotes/origin/main", sha);
  annotated(r, "v1.0.0", other);
  const before = gate(r, "refs/tags/v1.0.0", sha);
  assert.equal(before.ok, true, before.out);

  writeFileSync(join(r.dir, ".github", "release-signers"), signers(enno));
  r.g("update-ref", "refs/remotes/origin/main", commit(r, "remove it", null));
  r.g("checkout", "-q", sha);
  const result = gate(r, "refs/tags/v1.0.0", sha);
  assert.equal(result.ok, false);
  assert.match(result.out, /v1\.0\.0 carries no signature/);
});

test("a signed tag published under another name is refused", () => {
  const r = repo(enno);
  const sha = commit(r, "release", null);
  r.g("update-ref", "refs/remotes/origin/main", sha);
  annotated(r, "v1.0.0", enno);
  const object = r.g("rev-parse", "refs/tags/v1.0.0");
  r.g("update-ref", "refs/tags/v2.0.0", object);
  const result = gate(r, "refs/tags/v2.0.0", sha);
  assert.equal(result.ok, false);
  assert.match(result.out, /named v1\.0\.0, the ref v2\.0\.0/);
});

test("a tag moved after the run started is refused", () => {
  const r = repo(enno);
  const first = commit(r, "one", null);
  const second = commit(r, "two", null);
  r.g("update-ref", "refs/remotes/origin/main", second);
  annotated(r, "v1.0.0", enno, second);
  r.g("checkout", "-q", first);
  const result = gate(r, "refs/tags/v1.0.0", first);
  assert.equal(result.ok, false);
  assert.match(result.out, /points at/);
});

test("a checkout of another commit than the run's is refused", () => {
  const r = repo(enno);
  const first = commit(r, "one", null);
  const second = commit(r, "two", null);
  r.g("update-ref", "refs/remotes/origin/main", second);
  annotated(r, "v1.0.0", enno, first);
  const result = gate(r, "refs/tags/v1.0.0", first);
  assert.equal(result.ok, false);
  assert.match(result.out, /the checkout is/);
});

test("a ref that is not a release tag is refused", () => {
  const r = repo(enno);
  const sha = commit(r, "release", enno);
  r.g("update-ref", "refs/remotes/origin/main", sha);
  for (const ref of ["refs/heads/main", "refs/tags/v1.0", "refs/tags/v1.0.0-rc.1", ""]) {
    const result = gate(r, ref, sha);
    assert.equal(result.ok, false, ref);
    assert.match(result.out, /not a release tag/);
  }
});
