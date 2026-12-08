/**
 * What crosses the wire, restated for a package that must not depend on the
 * service it talks to.
 *
 * The service's own contracts are where these are authoritative. They are not
 * a dependency here, because applications in other repositories install this
 * package; the service's contract tests keep the two in step.
 */

/** One organisation this person belongs to, as this application is told it. */
export interface MembershipFact {
  orgId: string;
  orgSlug: string;
  orgDisplayName: string;
  /** owner, admin, member, billing or auditor. The directory's word. */
  orgRole: string;
  /**
   * The group (enterprise) this organisation belongs to, where it belongs to
   * one, else null. An application with a level above the organisation reads
   * its top level from here: an organisation with no group is its own.
   */
  enterpriseSlug: string | null;
  enterpriseDisplayName: string | null;
  teamSlugs: string[];
  /**
   * The role this organisation granted inside this application, from the list
   * the application published. Null means access has not been granted, which is
   * different from being granted nothing.
   */
  appRole: string | null;
  /** Which scope decided `appRole`, or null where nothing did. */
  appRoleFrom: string | null;
  /**
   * Whether staff admitted this organisation to this application, for an
   * application that admits companies one by one before Billing exists. Null
   * where the application admits everybody.
   */
  admitted: boolean | null;
}

/**
 * One group (enterprise) this person belongs to directly. Empty for almost
 * everybody; an organisation inside a group names it on its own
 * `MembershipFact`, so this is for the person who is in the group itself.
 */
export interface EnterpriseFact {
  enterpriseId: string;
  slug: string;
  displayName: string;
  /** owner, admin or member. The directory's word. */
  role: string;
}

/**
 * One provider account linked to this person. Told to a native product (Gelhaus
 * Solutions' own) only; every other product's answer has no `links`.
 */
export interface LinkFact {
  /** The provider's type: `github`, `gitlab`, `google` and so on. */
  provider: string;
  /** The configured provider it came through: `github`, or one app's own `gadvisory.github`. */
  providerSlug: string;
  /** The provider's own stable identifier for the account: GitHub's numeric id, as a string. */
  accountId: string;
  /**
   * The handle the provider shows, where it has one (GitHub's login), as of
   * the person's last sign-in through the link. It can change; `accountId`
   * cannot, so match on that. Null where there is none yet.
   */
  login: string | null;
}

/**
 * What is calling, when it is a machine belonging to a customer rather than a
 * person. It carries no `MembershipFact`, because a machine holds no directory
 * role, and its `id` is the subject: not pairwise, since a company is not hiding
 * its own machines from its own products.
 */
export interface ServiceAccountFact {
  id: string;
  name: string;
  orgId: string | null;
  orgSlug: string | null;
  enterpriseId: string | null;
  /** The role it reaches this application as. Null means no access was granted. */
  appRole: string | null;
  /**
   * Only on an answer asked for another application (Integrate's gateway):
   * whether staff admitted its company to it, null where every company is.
   */
  admitted?: boolean | null;
  /** Only on an answer asked for another application: where the machine sits in the tree. */
  place?: { projectId: string | null; workspaceId: string | null; groupId: string | null };
  /**
   * Every role it holds here, the policy chain's first (it is `appRole`), then
   * those Integrate granted it directly. Absent from an older service.
   */
  roles?: string[];
  /** What those roles and its single permissions add up to here. */
  permissions?: string[];
  /** Grants that hold only on some resources, which this application enforces. */
  conditions?: {
    role: string | null;
    permission: string | null;
    resourceType: string;
    resourceIds: string[];
  }[];
  /** Set when somebody acts as the account through this token: a person by this app's subject for them, or another account. */
  actingFor?: {
    principal: "person" | "service_account";
    subject: string | null;
    displayName: string | null;
  };
  /**
   * Set when the token is one of a key Integrate manages: a bearer key or a
   * token minted from a key pair. The service has already narrowed it to the
   * key's apps and to `permissions`. The rest is this application's to apply on
   * every request, because the answer is cached per token and cannot know where
   * one request came from: `keyRefusal` does it.
   */
  key?: {
    /** Integrate's id for the key, which its activity names. */
    id: string;
    /** What it may do here: the key's list, within what the account holds. */
    permissions: string[];
    /** Addresses and networks (CIDR) it may be used from; empty means anywhere. */
    addresses: string[];
    /** How it may call this application: rest, graphql, batches, events, mcp, delta. */
    surfaces: string[];
    /** The dated API version it is pinned to here, or null for the project's. */
    version: string | null;
  };
}

/**
 * The answer to "is this session still good, and who is behind it".
 *
 * `revalidateWithin` is on every answer including the negative ones, and it is
 * a promise rather than a hint: this answer may be cached for that many seconds
 * and no longer. That window is the revocation guarantee, and the client in
 * this package is what keeps applications from quietly widening it.
 */
export interface Introspection {
  active: boolean;
  /** Pairwise, stable for this application, different in every other. */
  subject?: string;
  email?: string | null;
  displayName?: string | null;
  memberships?: MembershipFact[];
  enterprises?: EnterpriseFact[];
  /**
   * The person's role on GPlatform's own staff. Only a native product is told,
   * and only for somebody who holds one; the ID token and userinfo say the same
   * as `gplatform_staff_role`.
   */
  staffRole?: "admin" | "support" | "auditor";
  /**
   * The person's linked provider accounts, such as GitHub's id and login. Only
   * a native product is told, and there an empty list means none.
   */
  links?: LinkFact[];
  /**
   * Whether the person has added an authenticator or a passkey at GPlatform
   * Identity. Only a native product is told. Absent means not told, which is
   * not `false`, and neither says how this session signed in.
   */
  hasSecondFactor?: boolean;
  /**
   * Where the person stands with GPlatform Identity's own terms. Only a native
   * product is told. Anything but `agreed` or `exempt` is this product's to
   * ask, with `terms` and `acceptTerms`; never where `impersonated`.
   */
  terms?: TermsStanding;
  expiresAt?: string;
  authAt?: string;
  /** Whether the last full authentication was inside the freshness window. */
  fresh?: boolean;
  /**
   * What kind of caller this is. Absent means a person. `service_account` is a
   * customer's machine, described on `serviceAccount`. `installation` is an
   * integration acting through one installation: its own subject,
   * no memberships, and `installation.permissions` saying what it may do here.
   */
  principal?: "person" | "service_account" | "installation";
  /** Set only when `principal` is `service_account`. */
  serviceAccount?: ServiceAccountFact;
  installation?: {
    id: string;
    integration: { slug: string; displayName: string };
    target: "organisation" | "team" | "person";
    orgId: string | null;
    orgSlug: string | null;
    teamSlug: string | null;
    permissions: string[];
    /** As on `ServiceAccountFact`: only on an answer asked for another application. */
    admitted?: boolean | null;
    /**
     * Set when the integration acts as one person who let it (user-to-server):
     * who, as this application knows them. `permissions` is then what the
     * installation was given and that person holds.
     */
    actingFor?: { subject: string; displayName: string | null };
  };
  /**
   * Only on an answer asked for another application (Integrate's gateway):
   * what this caller may do in it, whoever it is.
   */
  permissions?: string[];
  /**
   * Whether a member of staff is acting as this person, with their consent.
   * Never which one. What to do with it (record it, show a banner, refuse the
   * session) is this application's decision.
   */
  impersonated?: boolean;
  revalidateWithin: number;
}

/**
 * `asked`: a newer version is announced, not yet in force. `restricted`: the
 * version in force is not accepted, as for an account an import made; reading,
 * export and closing the account must stay open.
 */
export type TermsState = "agreed" | "asked" | "owed-paid" | "restricted" | "exempt";

export interface TermsStanding {
  state: TermsState;
  /** When the version not yet accepted binds, ISO; null where nothing is owed. */
  inForceFrom: string | null;
}

/** What the accept screen shows. */
export interface TermsView extends TermsStanding {
  terms: { liveUrl: string; archiveUrl: string | null };
  general: { liveUrl: string; archiveUrl: string };
  /** Set only where the announcement has to say what changes. */
  summary: { en: string; de: string } | null;
  acceptedAt: string | null;
}

/** What a sign-up or a sign-in hands back. The token is shown once. */
export interface AppSession {
  token: string;
  expiresAt: string;
  /** The identifier to store. It is the same one introspection reports. */
  subject: string;
}

export interface OfferedProvider {
  slug: string;
  type: string;
  displayName: string;
  iconUrl: string | null;
}

/** Where to send a browser, and when the flow stops being answerable. */
export interface ProviderRedirect {
  authorizeUrl: string;
  expiresAt: string;
}

/**
 * What a provider sign-in turned out to mean.
 *
 * `confirmation_required` is not a failure. The provider named an address that
 * already belongs to an account, a letter went to that mailbox, and nobody was
 * signed in. An application showing this should say so rather than showing an
 * error.
 */
export type ProviderOutcome =
  | {
      kind: "signed_in";
      token: string;
      expiresAt: string;
      subject?: string;
      /** True when this sign-in created the account rather than found it. */
      registered: boolean;
    }
  | { kind: "linked"; providerSlug: string }
  | { kind: "confirmation_required"; email: string };

/**
 * One person an application should no longer be treating as a user.
 *
 * The sweep covers the one gap revalidation does not. An application asks about
 * somebody when they sign in, so anybody who signs in is correct within the
 * window; somebody who never comes back is never asked about, and an account
 * disabled in the service can sit active in an application indefinitely.
 */
export interface DeprovisionEntry {
  /** Pairwise. The same identifier introspection reports and you stored. */
  subject: string;
  /** `suspended` or `disabled`. The status, never the reason behind it. */
  reason: string;
  /** When the status moved. Also the cursor to come back with. */
  since: string;
}

/**
 * A page of the sweep.
 *
 * At least once by design: the boundary entry is re-sent rather than skipped,
 * because deprovisioning somebody twice costs nothing and missing one is the
 * whole failure this exists to prevent. `nextSince` is present only when the
 * page filled, so its absence means the end of the list.
 */
export interface DeprovisionPage {
  entries: DeprovisionEntry[];
  nextSince?: string;
}

/**
 * Somebody whose name or address moved since this application last looked.
 *
 * The sweep beside this one covers people to stop holding. This covers people
 * to keep holding differently. A local row caches a display name and an address
 * so joins and list screens work without a round trip, and for somebody who
 * does not sign in those stay wrong indefinitely, which is the same gap
 * revalidation leaves.
 *
 * The values travel with the entry because there is no way to read a profile
 * back for somebody who is not presenting a session. Write them over the local
 * row as they stand rather than diffing: the entry is the current state, not a
 * change description, which is what makes replaying one safe.
 */
export interface ProfileChangeEntry {
  /** Pairwise. The same identifier introspection reports and you stored. */
  subject: string;
  /** As it now reads, or null where there is none. */
  displayName: string | null;
  /** The primary verified address, or null. The same one introspection reports. */
  email: string | null;
  /** When a cached fact last moved. Also the cursor to come back with. */
  since: string;
}

/**
 * A page of changed profiles.
 *
 * At least once, like the sweep: the boundary entry is re-sent rather than
 * skipped, and writing the same name twice costs nothing while missing one
 * leaves a wrong name nobody can account for. `nextSince` is present only when
 * the page filled.
 */
export interface ProfileChangePage {
  entries: ProfileChangeEntry[];
  nextSince?: string;
}

/**
 * One role this application understands, in its own words.
 *
 * A key and a label, and deliberately not a permission. The service stores the
 * key on a grant and hands it back on introspection; what it permits is decided
 * here, in this application. The label and the summary exist for the screen an
 * organisation owner uses to choose between roles, and nothing in the service
 * reads either of them.
 */
// --- linked scopes ----------------------------------------------------------

export type ScopeLinkKind = "organisation" | "enterprise";

/**
 * Why a link is over. `unlinked` is the application's own doing, `revoked` the
 * company's, `deleted` a company closed or gone, and `moved` a company that
 * left a group this application is also linked to.
 */
export type ScopeLinkEndReason = "unlinked" | "revoked" | "deleted" | "moved";

/** A company of a linked group, so it can be offered for linking too. */
export interface ScopeLinkCompany {
  id: string;
  slug: string;
  displayName: string;
  logoUrl: string | null;
}

export interface ScopeLink {
  id: string;
  kind: ScopeLinkKind;
  /** The organisation's or enterprise's id. Null once the scope is gone. */
  scopeId: string | null;
  /** Your own name for what you linked. */
  reference: string;
  createdAt: string;
  /** The scope as it is now. Absent on an ended link. */
  scope?: {
    slug: string;
    displayName: string;
    logoUrl: string | null;
    organisations?: ScopeLinkCompany[];
  };
  endedAt?: string;
  endReason?: ScopeLinkEndReason;
}

export interface ScopeLinkPage {
  links: ScopeLink[];
  cursor?: string;
}

/**
 * One person in a linked scope. A suspended one carries no name, address or
 * role: stop treating them as a member.
 */
export interface ScopeMember {
  /** Your pairwise subject for them, made if they never signed in with you. */
  subject: string;
  suspended: boolean;
  displayName: string | null;
  /** Their primary verified address. Never link an existing account of yours by it. */
  email: string | null;
  /** The role the linked scope gives them in your application, or null. */
  appRole: string | null;
  appRoleFrom: string | null;
  /** The role comes from a directory group, so it is the company's to change. */
  appRoleFromDirectory: boolean;
  /** The linked scope's group owns this account. */
  owned: boolean;
}

export interface ScopeRoster {
  link: ScopeLink;
  members: ScopeMember[];
  cursor?: string;
}

export type MembershipChange =
  | ({ type: "member"; linkId: string } & ScopeMember)
  | { type: "left"; linkId: string; subject: string }
  | { type: "link"; link: ScopeLink };

export interface MembershipChangePage {
  entries: MembershipChange[];
  /** Keep it and pass it as `since` next time. */
  cursor: string;
  more: boolean;
}

export interface RoleDescriptor {
  key: string;
  label: string;
  summary?: string;
  /** The permission keys this role lets somebody do, which the check API answers from. */
  permissions?: string[];
}

/** Why a check answered as it did. For logs; a call site reads `allowed`. */
export type CheckReason =
  | "granted"
  | "no_access"
  | "role_lacks_permission"
  | "unknown_permission"
  | "unknown_subject"
  | "inactive"
  /** The company pressed its panic button, so automation is refused inside it. */
  | "halted";

/**
 * One question for the check API: may this subject do this permission.
 *
 * `subject` is the id this application knows the person by (or a service
 * account's id), `permission` one of the keys it published, `org` an
 * organisation's id or slug to narrow the answer to, and `object` carried into
 * the audit record for the day tuples answer per object.
 */
export interface CheckInput {
  subject: string;
  permission: string;
  /** An organisation's id or slug. Not with `enterprise`. */
  org?: string;
  /**
   * An enterprise's id or slug, answered from what is said at the enterprise
   * and nothing below it. Not with `org`, and not with `object`.
   */
  enterprise?: string;
  object?: string;
}

/** The answer. */
export interface CheckResult {
  allowed: boolean;
  reason: CheckReason;
  role: string | null;
  decidedBy: string | null;
  org: { id: string; slug: string } | null;
  enterprise: { id: string; slug: string } | null;
  /**
   * Whether a no here is a statement about what the person holds, so for the
   * roles this application published it is the end of them. False where the
   * question reached nothing: an unpublished permission, a person this service
   * was never told about, an organisation or enterprise it has not got.
   */
  authoritative: boolean;
  consistency: "bounded" | "strong";
  freshForSeconds: number;
}

/**
 * Where somebody holds a permission (`subject`), or who holds it in one
 * organisation or enterprise (`org`, `enterprise`): name exactly one. By role
 * only, so a person who holds it on one shared object alone is not listed.
 */
export interface CheckListInput {
  permission: string;
  subject?: string;
  org?: string;
  enterprise?: string;
  /** One to 200; 100 where left out. */
  limit?: number;
  /** The `nextCursor` of the page before, and nothing else. */
  cursor?: string;
}

export interface CheckListPlace {
  level: "organisation" | "enterprise";
  id: string;
  slug: string;
  enterprise: { id: string; slug: string } | null;
  role: string;
  decidedBy: string;
}

export interface CheckListPerson {
  /** The id this application knows the person by. */
  subject: string;
  role: string;
  decidedBy: string;
}

/**
 * The answer to a listing: `places` for one by subject, `people` for one by
 * organisation or enterprise. A page may hold fewer than `limit` and still have
 * a `nextCursor`, so read until it is null.
 */
export interface CheckListResult {
  reason: CheckReason;
  authoritative: boolean;
  places: CheckListPlace[];
  people: CheckListPerson[];
  nextCursor: string | null;
  consistency: "bounded";
  freshForSeconds: number;
}

/**
 * One relationship tuple: on this object, this relation, for one
 * person or one team. `relation` is one of this application's shareable
 * permissions; name exactly one of `subject` (this application's id for a
 * person) and `team` (a team's id or slug in that organisation).
 */
export interface TupleInput {
  org: string;
  object: string;
  relation: string;
  subject?: string;
  team?: string;
}

/** A read path's answer, and where it came from. */
export interface CheckReadResolution {
  answer: CheckResult;
  from: "service" | "cache" | "grace";
  outage?: { error: Error; staleSeconds: number };
}

/**
 * One thing this application lets somebody do, which an MCP host asks for as a
 * scope.
 *
 * The key is namespaced by the product (`advisory:matters.read`) and is what a
 * token's `scope` carries. The label is the sentence a consent screen shows the
 * person: written by the application, because only it knows what a matter is.
 */
export interface PermissionDescriptor {
  key: string;
  label: string;
  level: "read" | "write" | "admin";
  /** Whether it may be granted on one object as a relationship tuple. */
  shareable?: boolean;
}

/** What a permission publish changed, and which live grants still name what it withdrew. */
export interface PublishPermissionsResult {
  published: number;
  stillGranted: { key: string; grants: number }[];
}

/** What a publish changed, and who it left behind. */
export interface PublishRolesResult {
  published: number;
  /**
   * Roles this publish withdrew that a live grant or policy still names.
   *
   * Nothing was deleted: the service does not take access away from people
   * because a deploy renamed something. Those grants keep handing back a key
   * this application no longer recognises, and nobody can write a new one, so
   * this list is what a deploy log should carry.
   */
  stillInUse: { key: string; grants: number; policies: number }[];
}

/** Every refusal from the service, with the sentence it gave. */
export class IdentityError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly body?: unknown,
  ) {
    super(message);
    this.name = "IdentityError";
  }
}

/**
 * A token for GPlatform Integrate's app link, from `linkToken()`.
 *
 * Five minutes long, and good for the link and nothing else. Send it as
 * `authorization: Bearer <token>` when the application opens a stream to the
 * link or publishes its declaration, and ask for a fresh one each time: the
 * link checks it once, when the stream opens.
 */
export interface LinkToken {
  token: string;
  /** When it stops being accepted, in milliseconds since the epoch. */
  expiresAtMs: number;
}

// --- allowances, limits, flags and holds -------------------------

/**
 * Whom the product is asking about: its own id for a person, and optionally the
 * company they act for (an id or a slug).
 */
export interface EntitlementsInput {
  subject: string;
  org?: string;
}

/** One number this person or company has, with where it came from. */
export interface EntitlementAllowance {
  key: string;
  kind: "ceiling" | "floor" | "rate" | "switch";
  /** Null is unlimited. */
  value: number | null;
  windowSeconds: number | null;
  source: "default" | "organisation" | "person";
}

/** A hold on the person or company, as far as the product may tell them. */
export interface EntitlementHold {
  id: string;
  kind: "suspend" | "restrict";
  reason: string;
  expiresAt: string | null;
  appealable: boolean;
}

/**
 * The answer. `closed` is true only on the one this package builds itself when
 * the service could not be reached and nothing was held: every flag off, no
 * allowance known (so nothing new is admitted), nothing existing withdrawn.
 */
export interface EntitlementsResult {
  hold: EntitlementHold | null;
  allowances: EntitlementAllowance[];
  flags: Record<string, boolean>;
  freshForSeconds: number;
  version: string;
  closed?: boolean;
}

export interface EntitlementsReadResolution {
  answer: EntitlementsResult;
  from: "service" | "cache" | "grace" | "closed";
  outage?: { error: Error; staleSeconds: number };
}

/**
 * One allowance as this application states it: its key, what kind
 * of number it is, the words a person reads and what everybody gets. Null as
 * the default is unlimited, for a ceiling or a rate only.
 */
export interface AllowanceDeclaration {
  key: string;
  kind: "ceiling" | "floor" | "rate" | "switch";
  label: string;
  unit?: string | null;
  defaultValue: number | null;
  /** The window a rate counts over, in seconds; a rate needs one. */
  windowSeconds?: number | null;
}

/** What a publish of allowances changed, and which withdrawn keys still carry grants. */
export interface PublishAllowancesResult {
  published: number;
  created: string[];
  changed: string[];
  withdrawn: { key: string; grants: number }[];
}
