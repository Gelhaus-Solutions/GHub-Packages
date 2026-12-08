/**
 * @ghub/gpid-sdk
 *
 * The client an enrolled application speaks GPlatform Identity with.
 *
 * One thing in here is not a convenience. The service promises that ending a
 * session takes effect everywhere within the window it states on every
 * introspection, whether or not any push nudge is delivered. That promise is
 * made of every application re-asking that often, and five applications each
 * writing their own caching is five chances to widen it to something that felt
 * reasonable. `IdentityClient.resolve` caches for exactly as long as the service
 * said, and there is deliberately no option to extend it.
 *
 * The second thing that is not a convenience is what happens when this service
 * cannot answer at all. `resolve` refuses, `resolveForRead` serves what it
 * already had for a bounded time and says so, and both numbers are constants
 * here rather than a decision each application makes for itself by accident.
 *
 * The nudge signature lives here too, both halves, because the service imports
 * the signing half from this package rather than keeping a copy: a wire format
 * written down twice is a wire format that disagrees with itself later.
 */

export { IntrospectionCache, type StaleAnswer } from "./cache.js";
export { CheckCache } from "./check.js";
export type { CompanyConnection, CompanyOutcome, CompanyRefusal, CompanyRoute } from "./company.js";
export { EntitlementsCache, allowanceAdmits, flagOn } from "./entitlements.js";
export {
  BILLING_RESOURCE,
  LINK_RESOURCE,
  IdentityClient,
  createIdentityClient,
  type ReadResolution,
  type IdentityClientOptions,
  type SignInInput,
  type SignUpInput,
} from "./client.js";
export { GRACE_CEILING_SECONDS, OUTAGE_RETRY_SECONDS, isOutage } from "./grace.js";
export {
  verifyState,
  type HostedSession,
  type HostedSignInInput,
  type HostedSignInStart,
} from "./hosted.js";
export { keyRefusal, type KeyCall, type KeyRefusal } from "./key.js";
export {
  PROTECTED_RESOURCE_PATH,
  mcpChallenge,
  protectedResourceMetadata,
  type ProtectedResourceMetadata,
} from "./mcp.js";
export {
  NUDGE_NONCE_HEADER,
  NUDGE_SIGNATURE_HEADER,
  NUDGE_SIGNATURE_VERSION,
  NUDGE_TIMESTAMP_HEADER,
  NUDGE_TIMESTAMP_TOLERANCE_SECONDS,
  nudgeKey,
  nudgeSigningBase,
  signNudge,
  signNudgeWithKey,
  verifyNudge,
  type NudgePayload,
  type NudgeRejection,
  type NudgeSignature,
  type NudgeVerification,
} from "./nudge.js";
export {
  IdentityError,
  type AllowanceDeclaration,
  type AppSession,
  type CheckInput,
  type CheckListInput,
  type CheckListPerson,
  type CheckListPlace,
  type CheckListResult,
  type CheckReadResolution,
  type CheckReason,
  type CheckResult,
  type EntitlementAllowance,
  type EntitlementHold,
  type EntitlementsInput,
  type EntitlementsReadResolution,
  type EntitlementsResult,
  type TupleInput,
  type DeprovisionEntry,
  type DeprovisionPage,
  type EnterpriseFact,
  type Introspection,
  type LinkFact,
  type LinkToken,
  type MembershipFact,
  type PermissionDescriptor,
  type PublishAllowancesResult,
  type PublishPermissionsResult,
  type ProfileChangeEntry,
  type ProfileChangePage,
  type PublishRolesResult,
  type RoleDescriptor,
  type ServiceAccountFact,
  type MembershipChange,
  type MembershipChangePage,
  type ScopeLink,
  type ScopeLinkCompany,
  type ScopeLinkEndReason,
  type ScopeLinkKind,
  type ScopeLinkPage,
  type ScopeMember,
  type ScopeRoster,
  type OfferedProvider,
  type ProviderOutcome,
  type ProviderRedirect,
  type TermsStanding,
  type TermsState,
  type TermsView,
} from "./types.js";

/** The names these had in `@ghub/gpsso-sdk`. */
export {
  IdentityClient as SsoClient,
  createIdentityClient as createSsoClient,
  type IdentityClientOptions as SsoClientOptions,
} from "./client.js";
export { IdentityError as SsoError } from "./types.js";
