/**
 * Git's credential protocol (`git help credential`), for a program git runs as its credential
 * helper: one token for the one repository git names. Nothing is kept, so `store` and `erase` do
 * nothing. Git names the repository only with `credential.useHttpPath` set.
 */

import type { GmintToken } from "./token";

export interface GitRepository {
  owner: string;
  repo: string;
}

export interface GitCredentialResult {
  /** For the helper's stdout. Empty: git asks its next helper. */
  output: string;
  /** For stderr. */
  warning?: string;
  /** Why no token came. `output` then tells git to stop; exit non-zero. */
  error?: Error;
}

/** git's `key=value` lines, up to the blank line that ends them. */
function attributes(input: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of input.split("\n")) {
    if (line === "") break;
    const eq = line.indexOf("=");
    if (eq > 0) out.set(line.slice(0, eq), line.slice(eq + 1));
  }
  return out;
}

/** `owner/repo`, as git names it for a clone, fetch, push or LFS call. */
function repositoryOf(path: string): GitRepository | null {
  const m = /^([A-Za-z0-9_-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?(?:\/info\/lfs)?\/?$/.exec(path);
  const owner = m?.[1];
  const repo = m?.[2];
  return owner && repo && repo !== "." && repo !== ".." ? { owner, repo } : null;
}

/**
 * Answers one call of the helper: `action` is git's argument, `input` what it wrote to stdin.
 * `mint` is asked only for a repository on `https://github.com`, and returns null for one it has no
 * grant for. Never rejects.
 */
export async function gitCredential(
  action: string,
  input: string,
  mint: (repository: GitRepository) => Promise<Pick<GmintToken, "reveal" | "expiresAt"> | null>,
): Promise<GitCredentialResult> {
  const asked = attributes(input);
  if (action !== "get" || asked.get("protocol") !== "https" || asked.get("host") !== "github.com")
    return { output: "" };
  const path = asked.get("path");
  if (path === undefined)
    return {
      output: "",
      warning: "git named no repository: set credential.https://github.com.useHttpPath to true",
    };
  const repository = repositoryOf(path);
  if (!repository) return { output: "" };
  try {
    const token = await mint(repository);
    if (!token) return { output: "" };
    const secret = token.reveal();
    // A line break would let the value say more than a password to git.
    if (!/^[\x21-\x7e]+$/.test(secret)) throw new Error("gmint: the token is not printable");
    const expires = Math.floor(token.expiresAt.getTime() / 1000);
    return {
      output: `username=x-access-token\npassword=${secret}\npassword_expiry_utc=${expires}\n`,
    };
  } catch (e) {
    // `quit` stops git from falling back to another credential or a prompt for this repository.
    return { output: "quit=true\n", error: e as Error };
  }
}
