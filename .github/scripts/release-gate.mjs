// Refuses a release unless Enno signed its tag and the tag is on main.
//
// The tag that started the run must point at a commit on main and be an
// annotated tag signed with a key in `.github/release-signers`. Anybody who can
// create a ref could otherwise publish any commit as any package. A signed
// commit is not enough: it shows the commit was made, not that it was chosen
// for release, so a lightweight, unsigned or foreign-signed tag refuses on any
// commit.
//
// The signers come from main's newest copy of the file, not from the tagged
// commit, so a key removed on main stops verifying for older tags too.
// ssh-keygen verifies the signature against the principal and the "git"
// namespace, and for a security-key signature also requires that the key was
// touched.
//
// Node built-ins only: this runs before any dependency is installed.

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const PRINCIPAL = "egelhaus@ennogelhaus.de";
const MAIN = "refs/remotes/origin/main";
const SIGNERS = ".github/release-signers";
const SSH_BEGIN = "-----BEGIN SSH SIGNATURE-----";
const SSH_END = "-----END SSH SIGNATURE-----";

class Refusal extends Error {}

function git(args, opts = {}) {
  return execFileSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    ...opts,
  });
}

function gitOk(args) {
  try {
    git(args);
    return true;
  } catch {
    return false;
  }
}

/** The payload a tag signature covers, and the signature, or null. */
export function splitTag(raw) {
  const at = raw.lastIndexOf(`\n${SSH_BEGIN}`);
  if (at < 0) return null;
  const signature = raw.slice(at + 1);
  if (!signature.trimEnd().endsWith(SSH_END)) return null;
  return { payload: raw.slice(0, at + 1), signature };
}

function verifies(signers, signed, dir) {
  if (!signed) return false;
  const sigFile = join(dir, "sig");
  writeFileSync(sigFile, signed.signature);
  try {
    execFileSync(
      "ssh-keygen",
      ["-Y", "verify", "-f", signers, "-I", PRINCIPAL, "-n", "git", "-s", sigFile],
      { input: signed.payload, stdio: ["pipe", "ignore", "pipe"] },
    );
    return true;
  } catch {
    return false;
  }
}

export function gate({ ref, sha }) {
  if (!ref || !/^refs\/tags\/v\d+\.\d+\.\d+$/.test(ref)) {
    throw new Refusal(`not a release tag: ${ref || "(none)"}`);
  }
  if (!sha) throw new Refusal("GITHUB_SHA is not set");
  const tag = ref.slice("refs/tags/".length);

  const commit = git(["rev-parse", "--verify", `${ref}^{commit}`]).trim();
  if (commit !== sha) throw new Refusal(`${tag} points at ${commit}, the run was for ${sha}`);
  const head = git(["rev-parse", "--verify", "HEAD"]).trim();
  if (head !== sha) throw new Refusal(`the checkout is ${head}, the run was for ${sha}`);

  if (!gitOk(["rev-parse", "--verify", "--quiet", MAIN])) throw new Refusal(`${MAIN} is missing`);
  if (!gitOk(["merge-base", "--is-ancestor", commit, MAIN])) {
    throw new Refusal(`${tag} is not on main`);
  }

  let signers;
  try {
    signers = git(["show", `${MAIN}:${SIGNERS}`]);
  } catch {
    throw new Refusal(`main has no ${SIGNERS}`);
  }

  const dir = mkdtempSync(join(tmpdir(), "release-gate-"));
  try {
    const signersFile = join(dir, "allowed_signers");
    writeFileSync(signersFile, signers);

    const object = git(["rev-parse", "--verify", ref]).trim();
    if (git(["cat-file", "-t", object]).trim() !== "tag") {
      throw new Refusal(`${tag} is a lightweight tag, not a signed one`);
    }
    const raw = git(["cat-file", "tag", object]);
    const name = /^tag (.+)$/m.exec(raw)?.[1];
    if (name !== tag) throw new Refusal(`the tag object is named ${name}, the ref ${tag}`);
    if (!verifies(signersFile, splitTag(raw), dir)) {
      throw new Refusal(`${tag} carries no signature by ${PRINCIPAL}`);
    }
    return `${tag}: tag signed by ${PRINCIPAL}`;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.stdout.write(`${gate({ ref: process.env.GITHUB_REF, sha: process.env.GITHUB_SHA })}\n`);
  } catch (error) {
    const message = error instanceof Refusal ? error.message : String(error?.stderr || error);
    console.error(`::error title=Release refused::${message}`);
    process.exit(1);
  }
}
