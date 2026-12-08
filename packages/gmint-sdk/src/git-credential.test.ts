import { describe, expect, it } from "vitest";
import { gitCredential, type GitRepository } from "./git-credential";

const input = (over: Record<string, string | undefined> = {}) =>
  Object.entries({ protocol: "https", host: "github.com", path: "acme/web.git", ...over })
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}=${v}\n`)
    .join("") + "\n";

describe("gitCredential", () => {
  const asked: GitRepository[] = [];
  const mint = async (repository: GitRepository) => {
    asked.push(repository);
    return { reveal: () => "ghs_abc", expiresAt: new Date("2099-01-01T00:00:00Z") };
  };

  it("answers a get with a token for the repository git names", async () => {
    for (const path of ["acme/web.git", "acme/web", "acme/web.git/info/lfs"]) {
      asked.length = 0;
      await expect(gitCredential("get", input({ path }), mint)).resolves.toEqual({
        output: "username=x-access-token\npassword=ghs_abc\npassword_expiry_utc=4070908800\n",
      });
      expect(asked).toEqual([{ owner: "acme", repo: "web" }]);
    }
  });

  it.each([
    ["store", {}],
    ["erase", {}],
    ["get", { host: "gitlab.com" }],
    ["get", { host: "github.com.example.org" }],
    ["get", { protocol: "http" }],
    ["get", { path: "acme" }],
    ["get", { path: "acme/web/extra" }],
    ["get", { path: "acme/.." }],
  ])("says nothing to %s %o and mints nothing", async (action, over) => {
    asked.length = 0;
    await expect(gitCredential(action, input(over), mint)).resolves.toEqual({ output: "" });
    expect(asked).toEqual([]);
  });

  it("says which setting makes git name the repository", async () => {
    const result = await gitCredential("get", input({ path: undefined }), mint);
    expect(result.output).toBe("");
    expect(result.warning).toContain("useHttpPath");
  });

  it("stays silent for a repository without a grant", async () => {
    await expect(gitCredential("get", input(), async () => null)).resolves.toEqual({ output: "" });
  });

  it("tells git to stop when the mint fails", async () => {
    const error = new Error("gmint: denied: refused");
    await expect(
      gitCredential("get", input(), async () => {
        throw error;
      }),
    ).resolves.toEqual({ output: "quit=true\n", error });
  });

  it("never writes a value with a line break", async () => {
    const result = await gitCredential("get", input(), async () => ({
      reveal: () => "ghs_a\nusername=other",
      expiresAt: new Date(0),
    }));
    expect(result.output).toBe("quit=true\n");
    expect(result.error?.message).not.toContain("ghs_a");
  });
});
