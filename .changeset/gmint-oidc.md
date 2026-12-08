---
"@ghub/gmint-sdk": minor
---

`GmintOidcClient` gets a token in a GitHub Actions job with the job's OIDC token instead of a client
key. Also new: `githubActionsIdToken`, `revokeToken(secret)` for a process that holds only the token
string, and `gitCredential` for a git credential helper.
