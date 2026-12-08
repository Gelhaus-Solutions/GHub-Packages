/**
 * The published surface, which is the only part of this package customers see.
 *
 * Every other test here imports the modules behind `index.ts` directly, so all
 * of them pass, and the package builds, with a name deleted from the barrel.
 * The break would arrive at a consumer on their next install.
 *
 * **Two halves, because a type is not there at run time.** The value exports are
 * compared as a set against the live module. The type exports cannot be: they
 * are erased, so a runtime check can say nothing about them. They are held by a
 * type-only import from the barrel instead, used in a position that fails
 * `pnpm typecheck` if one is removed or renamed.
 *
 * **It catches a name LEAVING, not a name arriving.** The value half compares a
 * set and would notice either, but the type half cannot: a type exported from
 * the barrel and not added to `HeldTypes` changes nothing here, because there
 * is nothing at run time to count and the interface only fails when a name it
 * already lists stops resolving. Measured, by exporting two types and watching
 * all three tests stay green. So adding an export means adding it here too, and
 * a green run on a new export means nothing.
 *
 * This is a shape guard and not a behaviour one. `sdk.test.ts` owns what these
 * do. What this owns is that they are still called what the last published
 * version called them, because a rename is invisible here and expensive
 * everywhere else.
 */

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as sdk from "./index.js";
import type {
  AllowanceDeclaration,
  AppSession,
  CheckInput,
  CheckListInput,
  CheckListPerson,
  CheckListPlace,
  CheckListResult,
  CheckReadResolution,
  CheckReason,
  CheckResult,
  CompanyConnection,
  CompanyOutcome,
  CompanyRefusal,
  CompanyRoute,
  EntitlementAllowance,
  EntitlementHold,
  EntitlementsInput,
  EntitlementsReadResolution,
  EntitlementsResult,
  TupleInput,
  DeprovisionEntry,
  DeprovisionPage,
  Introspection,
  EnterpriseFact,
  HostedSession,
  HostedSignInInput,
  HostedSignInStart,
  KeyCall,
  KeyRefusal,
  LinkToken,
  MembershipFact,
  NudgePayload,
  NudgeRejection,
  NudgeSignature,
  NudgeVerification,
  OfferedProvider,
  PermissionDescriptor,
  ProfileChangeEntry,
  ProfileChangePage,
  ProviderOutcome,
  ProtectedResourceMetadata,
  ProviderRedirect,
  PublishAllowancesResult,
  PublishPermissionsResult,
  PublishRolesResult,
  ReadResolution,
  RoleDescriptor,
  ServiceAccountFact,
  SignInInput,
  SignUpInput,
  IdentityClientOptions,
  SsoClientOptions,
  StaleAnswer,
  TermsStanding,
  TermsState,
  TermsView,
  MembershipChange,
  MembershipChangePage,
  ScopeLink,
  ScopeLinkCompany,
  ScopeLinkEndReason,
  ScopeLinkKind,
  ScopeLinkPage,
  ScopeMember,
  ScopeRoster,
} from "./index.js";

/**
 * How many names the barrel publishes in total, values and types together.
 *
 * Stated once so the two halves below are measured against the same number
 * rather than each against its own, which is how a surface loses a type export
 * and keeps a green suite.
 */
const PUBLISHED_NAMES = 96;

/** Every value the barrel publishes. A published name is a promise. */
const VALUES = [
  "BILLING_RESOURCE",
  "CheckCache",
  "EntitlementsCache",
  "GRACE_CEILING_SECONDS",
  "IntrospectionCache",
  "LINK_RESOURCE",
  "NUDGE_NONCE_HEADER",
  "NUDGE_SIGNATURE_HEADER",
  "NUDGE_SIGNATURE_VERSION",
  "NUDGE_TIMESTAMP_HEADER",
  "NUDGE_TIMESTAMP_TOLERANCE_SECONDS",
  "OUTAGE_RETRY_SECONDS",
  "PROTECTED_RESOURCE_PATH",
  "IdentityClient",
  "IdentityError",
  "SsoClient",
  "SsoError",
  "createSsoClient",
  "allowanceAdmits",
  "createIdentityClient",
  "flagOn",
  "isOutage",
  "keyRefusal",
  "mcpChallenge",
  "nudgeKey",
  "nudgeSigningBase",
  "protectedResourceMetadata",
  "signNudge",
  "signNudgeWithKey",
  "verifyNudge",
  "verifyState",
] as const;

/**
 * Every type the barrel publishes, held so the compiler notices one leaving.
 *
 * Each name is used in a type position. Removing one from `index.ts` makes this
 * declaration fail to compile, which is the only mechanism available: there is
 * nothing at run time to count.
 */
interface HeldTypes {
  allowanceDeclaration: AllowanceDeclaration;
  checkInput: CheckInput;
  checkListInput: CheckListInput;
  checkListPerson: CheckListPerson;
  checkListPlace: CheckListPlace;
  checkListResult: CheckListResult;
  checkRead: CheckReadResolution;
  checkReason: CheckReason;
  checkResult: CheckResult;
  companyConnection: CompanyConnection;
  companyOutcome: CompanyOutcome;
  companyRefusal: CompanyRefusal;
  companyRoute: CompanyRoute;
  entitlementAllowance: EntitlementAllowance;
  entitlementHold: EntitlementHold;
  entitlementsInput: EntitlementsInput;
  entitlementsRead: EntitlementsReadResolution;
  entitlementsResult: EntitlementsResult;
  tupleInput: TupleInput;
  introspectionCache: StaleAnswer;
  readResolution: ReadResolution;
  clientOptions: IdentityClientOptions;
  formerClientOptions: SsoClientOptions;
  signIn: SignInInput;
  signUp: SignUpInput;
  nudgePayload: NudgePayload;
  nudgeRejection: NudgeRejection;
  nudgeSignature: NudgeSignature;
  nudgeVerification: NudgeVerification;
  appSession: AppSession;
  deprovisionEntry: DeprovisionEntry;
  deprovisionPage: DeprovisionPage;
  introspection: Introspection;
  enterpriseFact: EnterpriseFact;
  hostedSession: HostedSession;
  hostedSignInInput: HostedSignInInput;
  hostedSignInStart: HostedSignInStart;
  keyCall: KeyCall;
  keyRefusal: KeyRefusal;
  linkToken: LinkToken;
  serviceAccountFact: ServiceAccountFact;
  membershipFact: MembershipFact;
  profileChangeEntry: ProfileChangeEntry;
  profileChangePage: ProfileChangePage;
  publishRoles: PublishRolesResult;
  roleDescriptor: RoleDescriptor;
  offeredProvider: OfferedProvider;
  providerOutcome: ProviderOutcome;
  providerRedirect: ProviderRedirect;
  permissionDescriptor: PermissionDescriptor;
  publishPermissions: PublishPermissionsResult;
  publishAllowances: PublishAllowancesResult;
  protectedResourceMetadata: ProtectedResourceMetadata;
  termsStanding: TermsStanding;
  termsState: TermsState;
  termsView: TermsView;
  membershipChange: MembershipChange;
  membershipChangePage: MembershipChangePage;
  scopeLink: ScopeLink;
  scopeLinkCompany: ScopeLinkCompany;
  scopeLinkEndReason: ScopeLinkEndReason;
  scopeLinkKind: ScopeLinkKind;
  scopeLinkPage: ScopeLinkPage;
  scopeMember: ScopeMember;
  scopeRoster: ScopeRoster;
}

describe("the published surface", () => {
  it("publishes exactly the values it published before", () => {
    const live = Object.keys(sdk).sort();

    expect(live).toEqual([...VALUES].sort());
  });

  it("holds every published type, checked by the compiler rather than here", () => {
    /*
      The real assertion is the `HeldTypes` declaration above: the compiler
      either resolves all of them against the barrel or it does not, and
      removing one from `index.ts` fails `pnpm typecheck` naming the member.

      The list below is what stops that interface quietly shrinking. It is typed
      `keyof HeldTypes`, so a name that is not held fails to compile, and its
      length is compared against the surface rather than to a number typed out
      twice. Nothing here can be satisfied by an empty interface.
    */
    const held: readonly (keyof HeldTypes)[] = [
      "allowanceDeclaration",
      "appSession",
      "checkInput",
      "checkListInput",
      "checkListPerson",
      "checkListPlace",
      "checkListResult",
      "checkRead",
      "checkReason",
      "checkResult",
      "clientOptions",
      "companyConnection",
      "companyOutcome",
      "companyRefusal",
      "companyRoute",
      "deprovisionEntry",
      "deprovisionPage",
      "enterpriseFact",
      "formerClientOptions",
      "entitlementAllowance",
      "entitlementHold",
      "entitlementsInput",
      "entitlementsRead",
      "entitlementsResult",
      "hostedSession",
      "hostedSignInInput",
      "hostedSignInStart",
      "introspection",
      "introspectionCache",
      "keyCall",
      "keyRefusal",
      "linkToken",
      "membershipFact",
      "nudgePayload",
      "nudgeRejection",
      "nudgeSignature",
      "nudgeVerification",
      "offeredProvider",
      "permissionDescriptor",
      "protectedResourceMetadata",
      "providerOutcome",
      "profileChangeEntry",
      "profileChangePage",
      "providerRedirect",
      "publishAllowances",
      "publishPermissions",
      "publishRoles",
      "readResolution",
      "roleDescriptor",
      "serviceAccountFact",
      "signIn",
      "signUp",
      "termsStanding",
      "termsState",
      "termsView",
      "tupleInput",
      "membershipChange",
      "membershipChangePage",
      "scopeLink",
      "scopeLinkCompany",
      "scopeLinkEndReason",
      "scopeLinkKind",
      "scopeLinkPage",
      "scopeMember",
      "scopeRoster",
    ];

    expect(new Set(held).size).toBe(held.length);
    expect(held).toHaveLength(PUBLISHED_NAMES - VALUES.length);
  });

  it("keeps the former names pointing at the same client and error", () => {
    expect(sdk.SsoClient).toBe(sdk.IdentityClient);
    expect(sdk.createSsoClient).toBe(sdk.createIdentityClient);
    expect(sdk.SsoError).toBe(sdk.IdentityError);
  });

  it("reaches the barrel rather than the modules behind it", () => {
    /*
      The whole point, and the thing that was missing. Every other test in this
      package imports `./client` or `./nudge` directly, so all of them pass on a
      package whose `index.ts` is empty. This one asks the question a customer
      asks: what does `@ghub/gpid-sdk` export?
    */
    expect(typeof sdk.createIdentityClient).toBe("function");
    expect(typeof sdk.verifyNudge).toBe("function");
    expect(typeof sdk.IntrospectionCache).toBe("function");
    expect(typeof sdk.IdentityError).toBe("function");
  });
});

describe("what the public package says", () => {
  it("names no work item, no plan step and no script of ours", () => {
    const root = join(__dirname, "..");
    const published = [
      "README.md",
      ...readdirSync(join(root, "src"))
        .filter((name) => !name.endsWith(".test.ts"))
        .map((name) => `src/${name}`),
    ];

    const internal =
      /\.mjs\b|\b(?:GPLAT[A-Z]*|GADVISORY|GCONTROL)-\d+|\b(?!S256\b)(?:[A-Z]|MA)\d{1,3}\b/;
    expect(
      published.filter((path) => internal.test(readFileSync(join(root, path), "utf8"))),
    ).toEqual([]);
  });
});
