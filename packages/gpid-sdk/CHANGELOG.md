# @ghub/gpid-sdk

## 0.1.5

### Patch Changes

- `check` takes an `enterprise` and answers from what is said at the enterprise alone, and its answer says whether it is `authoritative`.
  
  An organisation or an enterprise, never both, and no `object` with an enterprise. A role held in one company of a group never answers for the group. `authoritative` is false where the question reached nothing (a permission this application never published, a person or an organisation or enterprise the service does not have); a no that is authoritative is a statement about the roles this application published, so a product that lets this service decide its built-in roles may treat it as their end. Roles it never published stay its own.
  
  `checkList` turns the question round, a page at a time: with a `subject` it returns the organisations and enterprises where that person holds a permission, with an `org` or an `enterprise` the people this application knows who hold it there. By role only, never cached, and it throws when the service cannot be reached.
  
  It needs a service new enough to serve `/api/v1/apps/check/list`.
- A company's own sign-in from an application's sign-in screen: `routeSignIn` says
  whether an address signs in at its company's provider, `startCompanySignIn` sends
  the browser there, and `completeCompanySignIn` exchanges the code it brings back
  for a session and the subject. It needs a service new enough to serve
  `/api/v1/apps/connections`.
- `entitlements` and `entitlementsForRead` ask what a person or company may use
  here: allowances, flags and holds. `entitlements` throws when the service cannot
  answer; `entitlementsForRead` serves a held answer for the grace window and then
  answers closed. `allowanceAdmits` and `flagOn` read an answer.
- Signing in on GPlatform Identity's own pages, where passkeys work: `startHostedSignIn`
  gives the address to send the browser to with a fresh state and PKCE verifier,
  `verifyState` compares the state it brings back in constant time, and
  `completeHostedSignIn` exchanges the code for a session and the subject. It needs a service new enough to serve `/api/v1/apps/handoff`.
- Linked scopes: `createScopeLink`, `scopeLinks`, `endScopeLink`, `scopeRoster` and `membershipChanges`, and `handleNudge` says `membershipChanged` for the `membership` nudge.
- Renamed from `@ghub/gpsso-sdk`, and published to npmjs.com from the GHub-Packages repository. `SsoClient`, `createSsoClient`, `SsoClientOptions` and `SsoError` are now `IdentityClient`, `createIdentityClient`, `IdentityClientOptions` and `IdentityError`; the old names are still exported.
- A native application's session says where the person stands with GPlatform
  Identity's own terms (`terms`), and `terms()` and `acceptTerms()` show them and
  record the acceptance. An account made by an import or through a provider has
  accepted nothing until the product asks.
- `publishAllowances` replaces the allowances this application publishes, and
  `publishedAllowances` reads them back. It needs a service new enough to serve
  `/api/v1/apps/allowances`.
- `Introspection.hasSecondFactor`: a native application is told whether the person has added an authenticator or a passkey.
- `subjectFacts(subject)`: what introspection says about one of a native application's own subjects, with no session.

## 0.1.4

### Patch Changes

- `billingToken()` asks the token endpoint's client credentials grant for a
  token to Billing's machine door, where a product of the family reads its own
  plan. The same five-minute EdDSA `at+jwt` as `linkToken()`, with
  `BILLING_RESOURCE` (`urn:gplatform:billing`) as its audience, so neither token
  is good at the other door. Only a product of tier `native` is given one.
- `check` and `checkForRead` ask the check API whether a subject may do one of this application's permissions.

  The answer comes from the policy chain (enterprise, organisation, team, person)
  and from the permissions each published role carries: `publishRoles` now takes
  `permissions` on a role, naming keys already published with `publishPermissions`.
  Read `allowed` and nothing else; the reason is for logs, and every denial is
  recorded in the service's audit chain so it can be explained later.

  `check` reuses a bounded answer for the window the service states and throws when
  the service cannot be reached. `checkForRead` may serve a held answer for up to
  `GRACE_CEILING_SECONDS` past its window during an outage and says so. `strong`
  asks for an answer nobody caches, which the service records whatever it says. A
  revocation nudge for a subject drops that subject's cached answers too.

  A patch rather than a minor, per the 0.x convention. It needs a service new enough
  to serve `/api/v1/apps/check`.

- `writeTuple` and `removeTuple` share one object with one person or team, and `check` answers from them where a company has fine grained access on.

  A permission published with `shareable: true` may be granted on a single object
  as a relationship tuple. Tuples only ever add to what roles give, so `check`
  asks roles first and tuples second, and only when you pass an `object`. A
  company switches fine grained access on per application; while it is off a
  write is refused with a 409 and existing tuples are inert rather than deleted.
  Removing a tuple is never refused.

  A patch rather than a minor, per the 0.x convention. It needs a service new enough
  to serve `/api/v1/apps/tuples`.

- Introspection and the `gplatform_memberships` scope now say which group a company belongs to, and which groups a person is in.

  `MembershipFact` gains `enterpriseSlug` and `enterpriseDisplayName`, null for an
  ordinary company, and `appRoleFrom`, which scope decided `appRole` (null where
  nothing did). The service has sent all three for some time; the types did not
  name them, so a product had to read them off an untyped object.

  `Introspection` gains `enterprises`, an array of `EnterpriseFact`: the groups
  (enterprises) the person belongs to directly, each with its slug, name and the
  directory's role (owner, admin or member). Empty for almost everybody. A
  company inside a group names the group on its own `MembershipFact`, so this is
  for the person who is in the group itself, which no company row can say. The
  OIDC provider carries the same list as the `gplatform_enterprises` claim,
  under the `gplatform_memberships` scope, and the consent screen names it for
  somebody who is in a group.

  A product with a level above the company reads its top level from
  `enterpriseSlug`: a company with no group is its own. Nothing changes for a
  product that does not read these fields. The three new `MembershipFact` fields
  are required in the type because the service always sends them; a product that
  builds a `MembershipFact` by hand, in a test double for instance, needs to add
  them.

- Introspection can answer for an integration acting through an installation, and the check API can refuse with `halted`.

  `Introspection` gains `principal` and `installation`. A token minted for an
  installation (prefix `gpint_`) introspects as `principal: "installation"` with
  its own `inst_...` subject, no memberships, and `installation.permissions`: what
  it may do in the product asking, worked out at that moment. The check API
  answers for the same subject from the same arithmetic.

  A `gputs_` token is the same integration acting as one person who let it on
  SSO's consent screen: still the installation's subject at the top, so a product
  that has never heard of installations cannot mistake it for the person, with
  `installation.actingFor` naming who it acts for.

  `CheckReason` gains `halted`, returned for an installation or a bot inside a
  company whose owner or admin pressed its panic button. Nothing changes for a
  product that never meets an installation; a switch over `CheckReason` with no
  default needs the new case.

- Introspection now tells a native product the person's linked provider accounts.

  `Introspection` gains `links`, an array of `LinkFact`: for each provider account
  linked to the person, the provider's type (`github`), the configured provider's
  slug, the provider's own stable id (GitHub's numeric id, as a string) and the
  handle it shows (GitHub's login), as of the person's last sign-in through it.
  Match on `accountId`; the login can change.

  Only a product of tier `native` is told, the rule `staffRole` already keeps, and
  there an empty list means the person has none. A managed or external product's
  answer has no `links`. Nothing changes for a product that does
  not read the field.

- A product that runs an MCP server can now publish its permissions and serve the RFC 9728 document an MCP host looks for.

  `publishPermissions` replaces what this application says somebody may do in it:
  a namespaced key (`advisory:matters.read`), the sentence a consent screen shows,
  and whether it reads, writes or administers. Those keys are the scopes an MCP host
  asks for, and a withdrawn key is reported against the live grants still carrying
  it rather than taken from anybody.

  `protectedResourceMetadata` builds the document a product serves at
  `PROTECTED_RESOURCE_PATH` on its own origin, naming this service as the
  authorization server, and `mcpChallenge` is the `WWW-Authenticate` value that
  tells a host where it is. A token cut for an MCP host carries the product's MCP
  address as its audience; check the signature, the issuer, the expiry and that
  `aud` is your own address exactly.

  A patch rather than a minor, per the 0.x convention. It needs a service new
  enough to serve `/api/v1/apps/permissions` and `/api/v1/oidc/register`, and staff
  have to record the product's MCP address before any host can ask for it.

- `profileChanges` asks whose cached name or address this application is now holding wrongly.

  The sweep beside it covers people to stop holding. This covers people to keep
  holding differently. An application caches a display name and an address on its
  own row so joins and list screens work without a round trip, and `resolve`
  refreshes those only when somebody signs in. Anybody who has not signed in since
  March keeps whatever name they had then, on every screen.

  Run it on the same schedule as the sweep. Each entry is current state rather
  than a delta, so write it over the local row as it stands and replaying the
  at-least-once page boundary costs nothing.

  A patch rather than a minor, per the 0.x convention. Two caveats the number does
  not carry. It needs a service new enough to serve `/api/v1/apps/profile-changes`,
  which is the release adding `identities.profileChangedAt`, and against an older
  one the call is a 404 rather than an empty page. And it is refused for an
  `external` application: the entries carry the name and the address themselves,
  which is the disclosure `introspect` gates, and an OpenID Connect client receives
  those claims from the provider on each sign-in instead.

- `handleNudge` understands a `profile` nudge: somebody's name or address moved, and the application should pull `profileChanges()` now.

  The service now sends one to every application holding an account for the
  person whose tier may read the profile feed, on the same signed pipe as a
  revocation. Nothing has ended, so `handleNudge` drops the cached introspection
  answers for that subject (they carry the address that moved) and keeps the
  check answers, and returns `profileChanged: true` so the receiver can run the
  feed straight away. The nudge carries the subject and nothing else.

  A patch rather than a minor, per the 0.x convention. Nothing breaks on an older
  SDK: 0.1.2 and earlier read any nudge as a revocation and drop the check
  answers as well, which costs one extra check per person and is correct, and the
  scheduled feed still repairs the names.

- `signUp` carries the person's acceptance of the GPlatform SSO terms.

  `SignUpInput` gains a required `acceptTerms: true`. An account an application
  makes is a GPlatform SSO account, and the service now records which version of
  its terms the person accepted and when, so your sign-up form has to put them in
  front of the person: link https://gplatform.org/apps/gplatform-sso/terms beside
  your own terms, with a box they tick, and send `acceptTerms: true` only when it
  was ticked. The service picks the version; an application never names one.

  A patch rather than a minor, per the 0.x convention, and the caveat the number
  does not carry is that this breaks a caller. Against a service new enough to
  record consent, a sign-up without `acceptTerms` is refused with a 400 saying
  "accept the terms to create an account", and the compiler flags the missing
  field before that.

- A native product is told a person's role on GPlatform's own staff.

  `Introspection` gains `staffRole`, one of `admin`, `support` or `auditor`, set
  only when the person holds one and only on an answer to a product of tier
  `native`. The ID token and userinfo carry the same fact as the
  `gplatform_staff_role` claim, with no scope to ask for it. A managed or
  external product is never told who works here, on any of the three.
