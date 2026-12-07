# @ghub/billing-client

The client a Gelhaus Solutions product uses to talk to GPlatform Billing: it
states the features and limits a plan of the product can carry, and reads what a
company holds of it. Server side only, no runtime dependencies.

## Setting it up

The product is an application enrolled at GPlatform Identity. Its client id is
also its app id in Billing.

```ts
import { createBillingClient } from "@ghub/billing-client";

export const billing = createBillingClient({
  baseUrl: "https://bill.gplatform.org", // without /api
  tokenUrl: `${identityApiUrl}/api/v1/oidc/token`,
  clientId: "gadvisory",
  clientSecret: process.env.BILLING_CLIENT_SECRET!,
});
```

`timeoutMs` (one request, 5 seconds), `fetch` and `now` are optional.

## At start-up

```ts
await billing.declare({
  version: "1.14.0",
  features: [{ key: "teams", description: "Teams, granted access together." }],
  limits: [
    { key: "advisories", kind: "allowance", period: "monthly" },
    { key: "members", kind: "ceiling" },
  ],
});
```

A declaration replaces the one before it. Keys are lower case, start with a
letter and use `a-z 0-9 _ . : -`.

## What a company holds

```ts
const { answer, stale } = await billing.entitlement(identityOrgId);
const plan = answer.apps[0]; // none when the company holds nothing of the product
```

Billing is asked every time. An unchanged answer is not sent again, and when
Billing cannot be asked the last answer this process was given is returned with
`stale` set to the reason. With nothing held, the call throws.

A product that keeps the answer in its own database passes the version it holds,
and gets either the new answer or `unchanged`:

```ts
const read = await billing.entitlementSince(identityOrgId, row.version ?? null);
if (read.kind === "answer") await save(read.answer);
```

## Failures

Every failed call throws `BillingUnavailable`, whose `status` is the refusing
HTTP status or null. Catch it where the product starts: Billing being down is no
reason not to start.
