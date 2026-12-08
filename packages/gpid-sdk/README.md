# @ghub/gpid-sdk

The client an enrolled application speaks GPlatform Identity with.

## Why this exists rather than a page of documentation

The service promises that ending a session takes effect everywhere within the
window it states on every introspection, whether or not any push nudge is
delivered. That promise is made entirely of every application actually re-asking
that often.

Five applications each writing their own caching is five chances to widen the
window to something that felt reasonable, and the widening is invisible until
the morning somebody presses the button. So `resolve` caches for exactly as long
as the service said, and there is deliberately no option to extend it. An
application that wants to ask more often can; one that wants to ask less often
cannot.

## Using it

```ts
import { createIdentityClient } from "@ghub/gpid-sdk";

const identity = createIdentityClient({
  baseUrl: process.env.GPID_URL, // https://identity.gplatform.org
  appSlug: "gadvisory",
  appSecret: process.env.GPID_APP_SECRET, // given at enrolment
});

// On every request. Cached for exactly the window the service states.
const session = await identity.resolve(tokenFromCookie);
if (!session.active) return signInPage();

session.subject; // pairwise, and the id to store on your own rows
session.memberships; // the organisation, teams and the role it granted here
```

`subject` is the identifier to store. It is stable for this application,
different in every other, and it does not change when somebody's accounts are
merged or promoted.

Somebody who only reaches you with a token you issued has no session to
introspect. A `native` application asks by the subject instead:

```ts
const facts = await identity.subjectFacts(subject);
```

It answers like introspection, without the session fields. The company rules
that judge a session (its own sign-in, addresses, countries, sign-in age) are
not applied. A subject you do not hold is a 404.

## When this service cannot answer

The other thing in here that is not a convenience. Before this policy existed the
cache expired hard and every non-2xx threw, so what an application did during an
outage was whatever its error handling happened to do, decided five times by
accident. It is one decision now, and it is made at the call site by choosing a
method.

```ts
// Anything that changes something or reveals something. Refuses immediately.
const session = await identity.resolve(token);

// A read path. May serve the answer it already had, and says when it did.
const read = await identity.resolveForRead(token);
if (read.from === "grace") {
  log.warn({ staleSeconds: read.outage?.staleSeconds }, "serving a held answer");
}
render(read.answer);
```

`from` is `service`, `cache` or `grace`. An application that ignores it behaves
the way it did before, with the window bounded; one that reads it can log the
outage, show a banner, or leave the destructive buttons off the page.

**What grace does not do**, each of which somebody will expect it to:

- It does not invent an answer. Grace extends one already given, so a token this
  process has never resolved fails during an outage exactly as it does now.
- It does not survive the service answering no. A 401 or a 400 is an answer and
  is thrown, because a wrong secret behind a working page is the failure nobody
  finds until the cache empties. A 500, a 429, a timeout and a refused connection
  are outages.
- It does not keep a session alive past its own `expiresAt`, whatever is down.

**The numbers**, both constants in this package rather than a choice each
application makes:

|                         | Default | What it is                                                       |
| ----------------------- | ------- | ---------------------------------------------------------------- |
| `GRACE_CEILING_SECONDS` | 300     | How long past its window an answer may be served on a read path  |
| `OUTAGE_RETRY_SECONDS`  | 10      | How long a failure is believed before the service is tried again |

So during an outage a session ended at the worst possible moment keeps working on
read paths for up to the revalidation window plus the grace: six minutes in the
default configuration. That is the trade, and it is made in the direction of the
read path staying up, because refusing every read takes the whole product down
for everybody in order to close a window that matters for the handful of people
locked out in the same minute the service fell over. Anything where that trade is
wrong is not a read path, and should be calling `resolve`.

`maxGraceSeconds` shortens it and `maxGraceSeconds: 0` switches it off. Like
`maxCacheSeconds`, neither can lengthen anything.

## A machine calling with a key

A customer's machine calls as a service account (`principal: "service_account"`),
and when it uses a key GPlatform Integrate manages, `serviceAccount.key` carries
that key's limits. The service has already held it to the key's apps and
permissions. The addresses it may be used from, the ways it may call and the
API version it is pinned to are yours to apply, on every request: the answer is
cached per token, so it cannot know where one request came from. Until you
apply them, a key limited to one office's network works from anywhere.

```ts
import { keyRefusal } from "@ghub/gpid-sdk";

const session = await identity.resolve(bearerToken);
if (!session.active) return unauthorized();

const refusal = keyRefusal(session, {
  address: request.ip, // the socket, or a proxy you trust
  surface: "rest", // rest, graphql, batches, events, mcp, delta
  permission: "legal:documents.read", // what this operation needs, if anything
  version: request.headers["api-version"],
});
if (refusal !== null) return forbidden({ error: refusal });
```

It answers null for a person and for a token made without a key, so it can sit
on every request. Refuse with the code as it stands (`surface_not_allowed`,
`permission_not_allowed`, `address_not_allowed`, `version_not_allowed`):
Integrate decides a call with the same words in the same order, so a refusal
reads the same wherever it happens. An IPv4 client on a dual-stack socket
(`::ffff:203.0.113.7`) is read as the IPv4 address it is.

## Proving the application to Integrate's app link

GPlatform Integrate reaches a product over its app link: each instance of the
product dials out to Integrate and holds one stream open. The stream is proved
with a five minute token this service mints for the application, through the
client credentials grant with the application's own secret, for the link and
nothing else. Integrate checks it against the keys this service publishes, so
the secret never leaves the application and this service.

```ts
const { token } = await identity.linkToken();
// authorization: Bearer <token>, when opening a stream or publishing the declaration
```

Ask for a new one for every stream and every publish rather than keeping one:
the link checks it once, when the stream opens, and asks the instance to open a
new stream within the hour. Only a product of the family may have one; the
token endpoint's refusal comes back as an `IdentityError` with its sentence.

## Reading the plan from Billing

The same grant mints the token for Billing's machine door, where a product of
the family reads its own plan. Billing is its audience (`BILLING_RESOURCE`),
so it is never good at the link, and only a product of tier `native` is given
one.

```ts
const { token } = await identity.billingToken();
// authorization: Bearer <token>, on every read of the plan
```

## Signing people up and in

The application renders its own forms in its own branding and posts to its own
server, which calls these. The secret never reaches a browser.

```ts
const { token, expiresAt, subject } = await identity.signIn({ email, password, code });
```

An account made by an import or through a provider has accepted none of
GPlatform Identity's terms. `resolve` says so on `terms.state`:

```ts
if (session.terms?.state === "restricted" || session.terms?.state === "asked") {
  const { terms, general } = await identity.terms(token); // link both on your screen
  // once the person pressed accept:
  await identity.acceptTerms(token);
}
```

Signing in, reading, export and closing the account stay open to somebody who
does not accept.

## Providers

```ts
const providers = await identity.providers();
const { authorizeUrl } = await identity.startProviderSignIn("google", "https://app/callback");
// send the browser to authorizeUrl; it comes back to your callback with ?code=
const outcome = await identity.completeProvider(codeFromQuery);
```

`outcome.kind` is `signed_in`, `linked`, or `confirmation_required`. The last one
is **not** an error: the provider named an address that already belongs to an
account, a letter went to that mailbox, and nobody was signed in. Say that on the
screen rather than showing a failure.

## Signing in on GPlatform Identity's pages

Passkeys work only on GPlatform Identity's own origin. Send the browser there and it
comes back to your address with a one-time code; native applications only.

```ts
import { verifyState } from "@ghub/gpid-sdk";

const { url, state, codeVerifier } = identity.startHostedSignIn("https://app/auth/gpid/callback");
// keep state and codeVerifier in an HttpOnly cookie, then send the browser to url.
// It comes back to the callback with ?code=&state= or ?error=&state=.
if (!verifyState(stateFromCookie, req.query.state)) return refuse();
const { token, expiresAt, subject, authAt, methods } = await identity.completeHostedSignIn({
  code: codeFromQuery,
  returnTo: "https://app/auth/gpid/callback",
  codeVerifier,
});
```

The address must be registered for your application, exactly as you pass it.
The code is single use and lasts two minutes. `authAt` is when the person last
signed in, which can be hours before this. To ask for a recent one, pass the
same `maxAgeSeconds` to `startHostedSignIn` and `completeHostedSignIn`: the
exchange refuses an older sign-in, even if the browser dropped it from the
address.

## A company's own sign-in

Some addresses belong to a company that signs its people in at its own provider.
Ask when the address is typed, before showing a password field.

```ts
const route = await identity.routeSignIn(email);
if (route.kind === "connection") {
  // route.required: send them. Otherwise offer it beside your other ways in.
  const { authorizeUrl } = await identity.startCompanySignIn(
    route.connection.slug,
    `https://app/callback/company?state=${state}`, // and `state` in a cookie
  );
}

// On your callback, after comparing `state` with the cookie:
const outcome = await identity.completeCompanySignIn(codeFromQuery);
```

The callback address (origin and path) must be registered for the application.
The browser brings `?code=`, or `?error=` when the person turned back at the
provider. `outcome.kind` is `signed_in` or `confirmation_required`, read as for a
provider. A refusal throws an `IdentityError` at 403 whose `body.refusal` is a
`CompanyRefusal`; for `another_connection`, start `refusal.slug` instead, and
`two_accounts` means your account on that address is a different one from theirs.

## Saying what your roles are

The list an organisation owner is offered when they give somebody this product.
Publishing it from here rather than having an operator type it is the point: the
vocabulary comes from the thing it describes, so it is right on the day it is
deployed rather than on the day somebody last remembered.

```ts
// Once, at start-up.
const { stillInUse } = await identity.publishRoles([
  { key: "administrator", label: "Administrator", summary: "Runs the firm's account" },
  { key: "adviser", label: "Adviser", summary: "Works on matters they are assigned" },
  { key: "reader", label: "Reader", summary: "Can look and cannot change anything" },
]);

for (const role of stillInUse) {
  log.warn({ role }, "withdrew a role people are still granted");
}
```

**A key and a label, and never a permission.** The service stores the key on a
grant and hands it back on introspection. What the key permits is decided here,
in this application. The label and the summary exist for the person choosing on
that screen, and nothing in the service reads either of them: the moment a
descriptor carries permissions there are two authorization models, and they
disagree in front of a customer within a year.

**It replaces rather than merges**, because a merge would mean a role could
never be withdrawn: the union only grows and the thing withdrawn lives on in a
picker forever.

**Withdrawing a role revokes nobody.** The service does not take access away
from people because a deploy renamed something. `stillInUse` names the roles
this publish withdrew that a live grant or policy still holds, with counts:
those grants keep handing back a key this application no longer recognises, and
nobody can write a new one. It is a line worth putting in a deploy log.

An application that never calls this is not broken, it is a product an operator
enrols and types the roles for on the staff console, which is what anything
bought with OIDC bolted on will always be.

## The sweep, for the people who never come back

`resolve` is correct for everybody who signs in, because they are asked about
within the window. Somebody who has not signed in since March is never asked
about, so an account disabled in the service sits active here until something
looks. This is the something, and it is the only part of the protocol that runs
on a schedule rather than on a request.

```ts
// Weekly is enough, which is also what the service treats as current.
let since: string | undefined;
let deprovisioned = 0;

for (;;) {
  const page = await identity.deprovisions({ since });
  for (const entry of page.entries) {
    await deactivateLocalUser(entry.subject); // safe to repeat, see below
    deprovisioned += 1;
  }
  if (page.nextSince === undefined) break;
  since = page.nextSince;
}

await identity.reportSweep({ holding: await countActiveLocalUsers(), deprovisioned });
```

`entry.reason` is `suspended` or `disabled`, the status and never the reason
behind it. `entry.subject` is the same pairwise identifier introspection reports
and you stored.

**The page boundary is re-sent rather than skipped.** Deprovisioning has to be
safe to repeat, which it is when it is written as "make sure this person is not
active" rather than as a delta. That is deliberate: repeating one costs nothing
and missing one is the whole failure this exists to prevent.

**`reportSweep` is optional and worth doing.** The service knows how many people
it says are no longer active; it cannot know how many you still hold. Without it
an operator sees one number on the registry and no way to tell whether anything
acted on it, and an application that has never reported reads as never having
swept rather than as having nothing to do.

## Linked scopes

A `native` application can tie one of its own scopes to a company or a group,
and is then told who is in it. Only that scope, and only while the link stands.

```ts
await identity.createScopeLink({ token, kind: "organisation", scopeId, reference: "org:42" });

const roster = await identity.scopeRoster(linkId); // the first read, then every few hours
const moved = await identity.membershipChanges({ since }); // every minute, and on a nudge
```

- `createScopeLink` takes the owner's own session, signed in within five
  minutes. Check on your side that they own your scope.
- Every member has a pairwise subject, whether or not they have signed in with
  you. Match people by it, never by address.
- Until a member has signed in with you, only `scopeRoster` and
  `membershipChanges` answer about them: `check`, places, entitlements and the
  profile and deprovision feeds treat the subject as unknown or leave it out.
- `appRole` is what the linked scope itself says. A `suspended` member and a
  `left` entry both mean: remove what you mirrored.
- A `link` entry with `endedAt` ends it. `scopeRoster` throws 410 from then on.

## Being told about a revocation

Register a `revocationEndpoint` for the application and mount this on it. The
raw body is required: a signature is over bytes, and re-serialising a parsed
object produces different ones.

```ts
app.post("/internal/gpid-revocation", express.raw({ type: "*/*" }), (req, res) => {
  const outcome = identity.handleNudge(req.body.toString("utf8"), req.headers);
  if (!outcome.ok) return res.status(401).json({ error: outcome.rejection });
  res.json({ ok: true });
});
```

The nudge is the fast path and never the guarantee. An application that never
receives one is still correct: it finds out on its next `resolve`, inside the
window. Answer 401 on a bad signature; the service retries a few times and gives
up, which is the right behaviour for something nothing depends on.

The same endpoint is told when somebody's name or address moves, with
`scope: "profile"`. Nothing has ended: `handleNudge` drops the cached sessions
that carry the old address, keeps the check answers, and returns
`profileChanged: true`, which is the moment to run `profileChanges()` rather
than waiting for the schedule. The nudge names the subject and nothing else; the
new name comes from the feed. A receiver that ignores the flag is still correct,
because the scheduled run repairs the same rows.

The signature key is the digest of the application secret, so both ends have it
without anybody being issued a second credential. During a rotation, pass
`previousAppSecret` as well, or every nudge is refused until the deploy catches
up.

## Licence

Elastic License 2.0. Copyright (c) 2026 Gelhaus Solutions (Enno Gelhaus).
