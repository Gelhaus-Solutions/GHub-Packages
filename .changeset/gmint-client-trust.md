---
"@ghub/gmint-sdk": patch
---

`GmintClient` and `GmintOidcClient` fetch the server key statement before their first request while
they hold none, so a configured key the statement retired is refused from the first answer, not
after the first hourly look or never. `GmintClient`'s TLS refuses a server the pinned root did not
certify even with `NODE_TLS_REJECT_UNAUTHORIZED=0`, as `GmintOidcClient`'s already did.
