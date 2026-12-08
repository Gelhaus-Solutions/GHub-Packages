---
"@ghub/gmint-protocol": minor
"@ghub/gmint-sdk": minor
---

Server key statements: GMint's root signs the complete set of response keys, so clients follow a
rotation without a redeploy. The protocol adds `verifyKeyStatement`, `statementRoots`,
`keyStatementSigningInput` and `assembleKeyStatement` (SPEC section 9). The SDK fetches the
statement for an unknown key and once a day, and takes `serverKeysFile` and `onServerKeys`.
Once a statement is adopted its keys replace `serverKeys`. `onRenewError` also reports a statement
that failed, and `autoRenew: false` now turns off certificate renewal only: the hourly timer still
looks for a newer statement.
