# @ghub/gmint-sdk

The client for [GMint](https://ennogelhaus.de), the broker that holds GitHub App private keys.
Your service asks for exactly the installation, repositories and permissions one operation needs,
and gets a GitHub installation token that lives at most an hour. Your service never holds the App's
private key.

```ts
import { GmintClient } from "@ghub/gmint-sdk";

const gmint = new GmintClient({
  url: "https://mint.example.org:8443",
  instance: "prod-1",
  clientId: "gmint://gadvisory/api",
  signingKey: { kid: "gadv-api-2026-10", file: "/etc/gadvisory/gmint/sign.pem" },
  tls: {
    certFile: "/etc/gadvisory/gmint/client.pem",
    keyFile: "/etc/gadvisory/gmint/client.key",
    caFile: "/etc/gadvisory/gmint/root.pem",
  },
  serverKeys: { "gmint-resp-1": "<b64url Ed25519 public key>" },
  serverKeysFile: "/var/lib/gadvisory/gmint.keys",
  sequenceFile: "/var/lib/gadvisory/gmint.seq",
});

await using token = await gmint.getToken({
  grant: "gadvisory-git-sync",
  installationId: 12345678,
  repositoryIds: [111],
  permissions: { contents: "read" },
  tenant: session.scopeId, // from the authenticated session, never from stored config
});
await git.fetch({ auth: token.reveal() });
// leaving the block revokes the token on GitHub
```

## GitHub Actions

A job needs no client key: it asks with the OIDC token GitHub gives it, on GMint's OIDC listener.
Give the job `permissions: id-token: write`.

```ts
import { GmintOidcClient } from "@ghub/gmint-sdk";

const gmint = new GmintOidcClient({
  url: "https://mint.example.org:8447",
  instance: "prod-1",
  ca: process.env.GMINT_CA!, // the GMint root certificate, PEM
  serverKeys: { "gmint-resp-1": "<b64url Ed25519 public key>" },
});

await using token = await gmint.getToken({
  grant: "ci-release",
  installationId: 12345678,
  repositories: ["web"],
  permissions: { contents: "write" },
});
```

The answer is sealed to a key made for the one request, whose hash is in the OIDC token's audience,
and is checked as below. There is no approval to wait for: GMint allows the job or refuses it. Any
step of a job with `id-token: write` can ask for what that job may have.

`idToken(audience)` replaces the request to the runner. Wrap `githubActionsIdToken` there to mask
the token in the log. A process that holds only the token string, such as a post step, revokes it
with `revokeToken(secret)`, which rejects when GitHub did not.

The root-signed statement is fetched before the first attempt, so a key it retired is refused, and
again for an unknown server key. A listener that serves none leaves `serverKeys` in force: change
them when GMint rotates its keys.

## Git credential helper

`gitCredential(action, input, mint)` speaks git's credential protocol for `https://github.com`, with
either client:

```js
// git-credential.mjs, with `gmint` made as above
import { readFileSync } from "node:fs";
import { gitCredential } from "@ghub/gmint-sdk";

const result = await gitCredential(process.argv[2], readFileSync(0, "utf8"), ({ owner, repo }) =>
  owner === "acme"
    ? gmint.getToken({
        grant: "ci-fetch",
        installationId: 12345678,
        repositories: [repo],
        permissions: { contents: "read" },
      })
    : Promise.resolve(null),
);
process.stdout.write(result.output);
if (result.warning) console.error(result.warning);
if (result.error) {
  console.error(result.error.message);
  process.exitCode = 1;
}
```

```sh
git config --global credential.https://github.com.helper '!node /opt/acme/git-credential.mjs'
git config --global credential.https://github.com.useHttpPath true
```

## What it checks for you

- **TLS 1.3 with your client certificate**, trusting only the GMint root CA you pin, never the
  public WebPKI.
- **Your request is signed** with your Ed25519 key over the exact bytes sent, and **bound to the TLS
  connection** it travels on (RFC 9266), so a captured request is useless anywhere else.
- **GMint's answer is verified** against the server keys you pin, must answer your request and your
  connection, and is fresh. The token arrives **sealed to a key generated for this one request**.
- **Nothing wider than asked**: a token whose scope exceeds the request is refused.
- **Clone detection**: every request carries the next number of a durable counter; a second
  holder of your key shows up and gets you quarantined, which is what you want.

## Certificate renewal

Client certificates live 7 days. The client renews its certificate for the same key once two
thirds of its life are gone, checking on an hourly timer (which never keeps the process alive) and
before each `getToken`, and writes the new chain over `tls.certFile` in one step. Several
processes may share the files: a renewal one of them wrote is picked up by the others. A renewal
that fails is reported to `onRenewError` and the old certificate stays in use while it is valid,
so alert on that callback: a certificate that runs out cannot be renewed any more, only re-enrolled.
`renewCertificate()` renews at once; `close()` stops the timer; `autoRenew: false` turns renewal
off.

## Server key rotation

GMint rotates the keys it signs with by a statement of the new set, signed by the root you pin in
`tls.caFile`. The client fetches it before its first request when it holds none, when an answer is
signed by a key it does not know, and once a day on the hourly timer. Nothing to configure or
redeploy.

- `serverKeys` count until the first statement. From then on the statement's keys are the whole
  set, so a rotation after a compromise retires a configured key too.
- Set `serverKeysFile` (a writable path, one per instance): without it a restarted process fetches
  the statement again before its first request, and trusts `serverKeys` if that fails.
- `onServerKeys(kids, seq)` says what is in force. A statement that fails verification goes to
  `onRenewError`.

Versions before 0.4 never follow a rotation.

## Naming repositories

Name the repositories a token needs by id (`repositoryIds`) or, if you only know their names, by
name within the installation (`repositories: ["web", "api"]`). GitHub resolves the names, GMint
checks the ids it granted against your grant, and `token.scope` then carries both:
`repository_ids` with `repositories` holding the name of each, in the same order. Name neither for
an org-scoped token (organization permissions only), which only an org-scoped grant allows.

## Approvals

A grant can require an operator's approval before GMint mints. `getToken` then waits: GMint
answers that the request is pending, and the client asks again every 2 seconds, each time with a
signed poll on a fresh connection, until the operator approves (the token is minted then, and
`getToken` returns it as usual), refuses (`denied`), or the approval lapses (`approval_expired`,
5 minutes after the request). The request is never sent twice, so a wait asks for one approval.

```ts
const stop = new AbortController();
await using token = await gmint.getToken(
  {
    grant: "gadvisory-release",
    installationId: 12345678,
    repositoryIds: [111],
    permissions: { contents: "write" },
  },
  {
    onApprovalPending: (id) => log.info(`GMint approval ${id} waits for an operator`),
    approvalTimeoutMs: 120_000, // give up sooner than GMint does
    signal: stop.signal, // e.g. the caller's own request being cancelled
  },
);
```

`onApprovalPending` is called once, with the approval's id, which is what the operator sees; it
tells the caller what it waits for. `approvalPollMs` (default 2000) sets the interval and
`approvalTimeoutMs` (default 300 000) how long to wait; after that, or when `signal` aborts,
`getToken` throws `approval_required` with the approval's id in the message. A poll that meets an
outage is simply asked again at the next turn. The key the token is sealed to lives only as long
as the wait.

## Handling the token

`GmintToken` never prints itself: `String(token)`, `JSON.stringify(token)` and `util.inspect`
show `[GmintToken redacted]`. Read the secret with `reveal()` and pass it straight to the call that
needs it. `revoke()` (or `await using`) revokes it on GitHub.

Key files must be `chmod 600`; the client refuses anything group- or world-readable.

## Security guidance

- Keep the TLS key, the signing key and the sequence file on the host that calls GMint, `chmod 600`,
  never in an image or a repository. Where you can, keep the signing key on hardware or a separate
  host: against a compromised GMint edge holding a stolen key, the request signature is the only
  defence.
- Take the tenant from the authenticated session, never from stored configuration or the request,
  and keep your own per-tenant installation mapping. GMint checks the tenant against the grant
  again, so either side alone stops a request for another tenant's installation.
- Ask for the least: the one installation, the named repositories and the permissions this
  operation uses. Leaving them out is an error, never "everything".
- Give each replica its own identity unless replicas share the sequence file: a second holder of
  the same key looks exactly like a cloned key and gets the client quarantined.
- `await using` the token and pass `reveal()` straight to the call that needs it; never log, store
  or return it.
- Treat `locked_down` as its own state (GitHub access is locked down), `untrusted` as an attack,
  and retry only what `retryable` allows.
- Wire `onRenewError` to your alerting, and pin GMint's server keys and root as the operator gives
  them to you, never as fetched from the network. Later keys come from root-signed statements only.

## NestJS

[`examples/nestjs/gmint.module.ts`](examples/nestjs/gmint.module.ts) replaces a token service that
held the GitHub App's private key with one that holds none. It type-checks against this package
(`pnpm typecheck:examples`).

```ts
@Module({ imports: [GmintModule.forRoot(gmintOptions)] })
export class GitSyncModule {}

// in a service that injects GmintTokenService:
await using token = await this.gmint.tokenForInstallation({
  grant: "gadvisory-git-sync",
  installationId: row.installationId,
  repositoryIds: [row.repositoryId],
  permissions: { contents: "read" },
  tenant: session.scopeId,
});
await git.fetch({ auth: token.reveal() });
```

`tokenForInstallation` maps GMint's codes to HTTP exceptions: `locked_down` to a 503 that says so,
`denied` and `quarantined` to 403, `untrusted` to a logged 500.

## Errors

`GmintError.code` is one of the protocol's stable codes (`denied`, `locked_down`,
`witness_stale`, `rate_limited`, `unavailable`, `approval_required`, `approval_expired`, ...),
`transport`, or `untrusted`. `untrusted` means a response failed verification: treat it as an
attack, not an outage. `retryable` says whether trying again later can help; the client already
retries those a few times. The approval codes are not retryable: trying again asks for a new
approval.

No third-party dependencies. The wire protocol is [`@ghub/gmint-protocol`](../gmint-protocol).

## Licence

Elastic License 2.0. See [LICENSE](../../LICENSE).
