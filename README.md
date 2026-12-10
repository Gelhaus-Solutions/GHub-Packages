# GHub-Packages

The packages the Gelhaus Solutions products share. A package lives here when it is
published and more than one product depends on it. A package only one product uses
stays in that product's repository.

| Package                                             | What it is                                                                                   |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| [`@ghub/ui`](packages/ui)                           | The design system: hand-rolled, accessible React components                                  |
| [`@ghub/tokens`](packages/tokens)                   | The design tokens behind it, as a Tailwind v4 theme                                          |
| [`@ghub/tack`](packages/tack)                       | Tack, the GHub apps' design system: React components, tokens and fonts                       |
| [`@ghub/totp`](packages/totp)                       | TOTP (RFC 6238) for sign-in, with no runtime dependencies                                    |
| [`@ghub/gpid-sdk`](packages/gpid-sdk)               | An application's client for GPlatform Identity: sign-in, sessions, checks, revocation nudges |
| [`@ghub/legal-rules`](packages/legal-rules)         | The consent rules: where an account stands with its terms, from a signed snapshot            |
| [`@ghub/legal-client`](packages/legal-client)       | A product's client for GPlatform Legal: standings, acceptances, an outbox                    |
| [`@ghub/billing-client`](packages/billing-client)   | A product's client for GPlatform Billing: its features and limits, what a company holds      |
| [`@ghub/gmint-protocol`](packages/gmint-protocol)   | GMint's wire protocol: signed, channel-bound requests, HPKE-sealed responses                 |
| [`@ghub/gmint-sdk`](packages/gmint-sdk)             | The GMint client: short-lived, narrowly scoped GitHub App tokens, verified end to end        |
| [`@ghub/sshsig`](packages/sshsig)                   | SSHSIG verification for hardware-key signatures, shared by GMint and GLockdown               |
| [`@ghub/agent-protocol`](packages/agent-protocol)   | The GOpen agents' wire protocol, server half: signed requests and key proofs                 |
| [`@ghub/glockdown-sdk`](packages/glockdown-sdk)     | GLockdown for apps: the stage the agent set for the app, and raising the app one rung        |
| [`@ghub/identity-chrome`](packages/identity-chrome) | The shared header controls: the apps picker and the account popup, browser and server halves |
| [`agentcore`](packages/agentcore)                   | The GOpen agents' shared core in Go: key, signed requests, verified bundles, atomic apply    |

## Working on it

Node 22 and pnpm 11.

```sh
pnpm install
pnpm build
pnpm test
pnpm lint
pnpm typecheck
```

`@ghub/ui`'s contrast tests read the token files from `packages/tokens` directly, so a
palette change that breaks a WCAG 2.2 AA ratio fails here, before it reaches any product.

`@ghub/legal-client`'s outbox tests run against Postgres too when
`TERMS_CLIENT_TEST_DATABASE_URL` names a database to try them in (each run makes a schema of
its own and drops it); without it they are skipped.

A change to a published package carries a changeset (`pnpm changeset`).

`agentcore` is a Go module, outside pnpm's workspace: `make test` and `make lint` in its
directory. It is released as `packages/agentcore/vX.Y.Z` tags, which the Go toolchain resolves as
`github.com/gelhaus-solutions/ghub-packages/packages/agentcore`.

## Licence

Elastic License 2.0. Source-available: you may read, self-host and modify it for your own
organisation. You may not offer it as a service, and you may not circumvent the
licence-key functionality. See [LICENSE](LICENSE).

Copyright (c) 2026 Gelhaus Solutions (Enno Gelhaus). Built and maintained by
[Gelhaus Solutions](https://ennogelhaus.de).
