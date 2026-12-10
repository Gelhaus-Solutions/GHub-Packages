/**
 * The client an enrolled application speaks GPlatform Identity with.
 *
 * There is one reason this package exists rather than a page of documentation:
 * the revalidation window. The service promises that ending a session is
 * effective everywhere within `revalidateWithin` seconds whether or not any push
 * nudge is delivered, and that promise is made of every application actually
 * re-asking that often. Five applications each writing their own caching is five
 * chances to widen it to something that felt reasonable, and the widening is
 * invisible until the morning it matters.
 *
 * So `resolve` is the method to use, it caches for exactly as long as the
 * service said and not a second more, and there is no option to extend it.
 *
 * Everything else here is a thin call. The application's own server holds the
 * secret and renders its own forms; this only carries the request.
 */

import { IntrospectionCache } from "./cache.js";
import { CheckCache } from "./check.js";
import type { CompanyOutcome, CompanyRoute } from "./company.js";
import { EntitlementsCache, closedEntitlements } from "./entitlements.js";
import { OUTAGE_RETRY_SECONDS, isOutage } from "./grace.js";
import {
  hostedSignIn,
  type HostedSession,
  type HostedSignInInput,
  type HostedSignInStart,
} from "./hosted.js";
import {
  NUDGE_NONCE_HEADER,
  NUDGE_SIGNATURE_HEADER,
  NUDGE_TIMESTAMP_HEADER,
  verifyNudge,
  type NudgeVerification,
} from "./nudge.js";
import {
  IdentityError,
  type AppSession,
  type LinkToken,
  type DeprovisionPage,
  type ProfileChangePage,
  type MembershipChangePage,
  type ScopeLink,
  type ScopeLinkKind,
  type ScopeLinkPage,
  type ScopeRoster,
  type Introspection,
  type CheckInput,
  type CheckListInput,
  type CheckListResult,
  type CheckReadResolution,
  type CheckResult,
  type EntitlementsInput,
  type EntitlementsReadResolution,
  type EntitlementsResult,
  type TupleInput,
  type PermissionDescriptor,
  type PublishPermissionsResult,
  type AllowanceDeclaration,
  type PublishAllowancesResult,
  type PublishRolesResult,
  type RoleDescriptor,
  type OfferedProvider,
  type ProviderOutcome,
  type ProviderRedirect,
  type TermsView,
} from "./types.js";

/** The app link's name as a resource, which a link token is for (RFC 8707). */
export const LINK_RESOURCE = "urn:gplatform:integrate:link";

/** Billing's machine door as a resource, where a product of the family reads its plan. */
export const BILLING_RESOURCE = "urn:gplatform:billing";

/** The OIDC token endpoint, where a link token is minted. A literal, which the service checks against its routes. */
const TOKEN_PATH = "/api/v1/oidc/token";

export interface IdentityClientOptions {
  /** The service's public URL, with or without a trailing slash. */
  baseUrl: string;
  /** This application's slug, which is also its `client_id` on the OIDC side. */
  appSlug: string;
  /** The secret given at enrolment. Never sent to a browser. */
  appSecret: string;
  /**
   * The previous secret, during a rotation.
   *
   * Only used to check an inbound nudge: the service signs with whichever it
   * holds, and an application deployed a minute later would otherwise refuse
   * every nudge until it caught up.
   */
  previousAppSecret?: string;
  /**
   * A ceiling on caching, in seconds, for an application that wants to re-ask
   * more often than the service requires. It can only shorten the window.
   */
  maxCacheSeconds?: number;
  /**
   * A ceiling in seconds on the grace `resolveForRead` gets during an outage.
   *
   * Defaults to the package's constant, and like the one above it can only
   * shorten. Zero switches grace off, which is the right setting for an
   * application whose read paths are not read paths in the sense that word has
   * here: one where being shown a page is itself the thing worth protecting.
   */
  maxGraceSeconds?: number;
  /** Milliseconds. A call that hangs must not hang a page render. */
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface SignUpInput {
  email: string;
  password: string;
  displayName?: string;
  /**
   * The person ticked a box accepting the GPlatform Identity terms on your form.
   *
   * Required, and only `true` is accepted. The account this makes is a
   * GPlatform Identity account, so your sign-up form links
   * https://gplatform.org/apps/gplatform-sso/terms beside your own terms and
   * sends this only when the box was ticked. The service records which version
   * that was; you do not name one.
   */
  acceptTerms: true;
}

export interface SignInInput {
  email: string;
  password: string;
  /** The second factor, when this person has one enrolled. */
  code?: string;
}

/**
 * A read path's answer, and where it came from.
 *
 * The provenance is not decoration. An application serving a stale answer is
 * making a promise it cannot currently check, and the least it can do is know
 * that it is: log it, show a banner, leave the destructive buttons out of the
 * page. An application that ignores `from` has the behaviour it had before this
 * existed, only with the window bounded.
 */
export interface ReadResolution {
  answer: Introspection;
  from: "service" | "cache" | "grace";
  /** Set only when `from` is `grace`: what went wrong and how old this is. */
  outage?: { error: Error; staleSeconds: number };
}

export class IdentityClient {
  readonly cache: IntrospectionCache;
  /** Bounded check answers, kept no longer than the service said. */
  readonly checks = new CheckCache();
  /** Allowance, flag and hold answers, kept no longer than the service said. */
  readonly entitlementAnswers = new EntitlementsCache();
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;
  /**
   * When the service was last found to be unreachable, so a read path does not
   * wait out a timeout per request during an outage.
   *
   * A property of the service rather than of any token, which is why it is one
   * field rather than one per entry. Cleared by any successful call.
   */
  private outageSinceMs: number | undefined;
  /** The failure behind it, so a read path can report the real reason. */
  private lastOutage: Error | undefined;

  constructor(private readonly options: IdentityClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.timeoutMs = options.timeoutMs ?? 5_000;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.cache = new IntrospectionCache(
      options.maxCacheSeconds ?? Number.POSITIVE_INFINITY,
      options.maxGraceSeconds,
    );
  }

  // --- the one that matters -------------------------------------------------

  /**
   * Who is behind this session token, asking the service no more often than it
   * requires and no less.
   *
   * Use this on every request. It is the whole point of the package.
   */
  async resolve(token: string, nowMs: number = Date.now()): Promise<Introspection> {
    const cached = this.cache.get(token, nowMs);
    if (cached !== undefined) return cached;

    const answer = await this.introspect(token);
    this.cache.set(token, answer, nowMs);
    return answer;
  }

  /**
   * Where a person holds a permission, or who holds it in one organisation or
   * enterprise, one page at a time (`nextCursor` until it is null).
   *
   * Never cached and never served from grace: a listing floors a list or fills a
   * picker, and a stale one shows somebody what they may no longer see. When
   * the service cannot be reached this throws.
   */
  async checkList(input: CheckListInput): Promise<CheckListResult> {
    return this.post<CheckListResult>("/api/v1/apps/check/list", input);
  }

  /**
   * The same question on a read path, which may be answered from what was held
   * if this service cannot be reached.
   *
   * **Use `resolve` for anything that changes something or reveals something,
   * and this for the rest.** That is the whole policy, and it is two methods
   * rather than an option so that the choice is visible in the code that made
   * it. `grace.ts` holds the argument and the numbers.
   *
   * Three things this does not do, each of which somebody will expect it to.
   * It does not invent an answer: grace extends an answer already given, so a
   * token this process has never resolved fails during an outage exactly as it
   * does today. It does not survive the service answering no: a 401 or a 400 is
   * an answer and is thrown, because hiding a wrong secret behind a working page
   * is the failure nobody finds until the cache empties. And it does not keep a
   * session alive past its own expiry, whatever the outage.
   */
  async resolveForRead(token: string, nowMs: number = Date.now()): Promise<ReadResolution> {
    const cached = this.cache.get(token, nowMs);
    if (cached !== undefined) return { answer: cached, from: "cache" };

    /**
     * During a believed outage, serve what is held without calling. Without
     * this the policy makes an outage worse: every read would wait out the full
     * timeout before falling back, so a page making three of them takes three
     * timeouts to render what it was going to render anyway.
     *
     * With nothing held there is nothing to serve, so it falls through and asks.
     * That is also how the service is noticed coming back.
     */
    if (
      this.outageSinceMs !== undefined &&
      nowMs - this.outageSinceMs < OUTAGE_RETRY_SECONDS * 1000
    ) {
      const held = this.cache.getStale(token, nowMs);
      if (held !== undefined) {
        return {
          answer: held.answer,
          from: "grace",
          outage: {
            error: this.lastOutage ?? new Error("unreachable"),
            staleSeconds: held.staleSeconds,
          },
        };
      }
    }

    try {
      const answer = await this.introspect(token);
      this.cache.set(token, answer, nowMs);
      return { answer, from: "service" };
    } catch (error) {
      if (!isOutage(error)) throw error;

      // Timed from the start of the attempt rather than its end, so the gap
      // before the next one is this minus the timeout. Deliberate: a clock read
      // here would make the window untestable for the sake of five seconds.
      this.outageSinceMs = nowMs;
      this.lastOutage = error as Error;

      const held = this.cache.getStale(token, nowMs);
      if (held === undefined) throw error;
      return {
        answer: held.answer,
        from: "grace",
        outage: { error: error as Error, staleSeconds: held.staleSeconds },
      };
    }
  }

  // --- the check API -----------------------------------------------------------

  /**
   * May this subject do this permission. For anything that changes something
   * or reveals something: a bounded answer is reused inside its window, and
   * when the service cannot be reached this throws rather than guess.
   *
   * `strong` asks for an answer nobody caches, which the service also records
   * whatever it says. Use it where the decision has to be true now: before
   * changing who can reach something, or on a step that cannot be undone.
   */
  async check(
    input: CheckInput,
    options: { strong?: boolean } = {},
    nowMs: number = Date.now(),
  ): Promise<CheckResult> {
    if (options.strong !== true) {
      const cached = this.checks.get(input, nowMs);
      if (cached !== undefined) return cached;
    }
    const answer = await this.post<CheckResult>("/api/v1/apps/check", {
      ...input,
      consistency: options.strong === true ? "strong" : "bounded",
    });
    this.checks.set(input, answer, nowMs);
    return answer;
  }

  /**
   * The same question on a read path, which may be answered from what was held
   * while the service cannot be reached, for at most `GRACE_CEILING_SECONDS`
   * past its window. An answer the service gave (a refusal included) is never
   * replaced by an older one; only an outage reaches the held copy.
   */
  async checkForRead(input: CheckInput, nowMs: number = Date.now()): Promise<CheckReadResolution> {
    const cached = this.checks.get(input, nowMs);
    if (cached !== undefined) return { answer: cached, from: "cache" };

    if (
      this.outageSinceMs !== undefined &&
      nowMs - this.outageSinceMs < OUTAGE_RETRY_SECONDS * 1000
    ) {
      const held = this.checks.getStale(input, nowMs);
      if (held !== undefined) {
        return {
          answer: held.answer,
          from: "grace",
          outage: {
            error: this.lastOutage ?? new Error("unreachable"),
            staleSeconds: held.staleSeconds,
          },
        };
      }
    }

    try {
      const answer = await this.post<CheckResult>("/api/v1/apps/check", {
        ...input,
        consistency: "bounded",
      });
      this.checks.set(input, answer, nowMs);
      return { answer, from: "service" };
    } catch (error) {
      if (!isOutage(error)) throw error;
      this.outageSinceMs = nowMs;
      this.lastOutage = error as Error;
      const held = this.checks.getStale(input, nowMs);
      if (held === undefined) throw error;
      return {
        answer: held.answer,
        from: "grace",
        outage: { error: error as Error, staleSeconds: held.staleSeconds },
      };
    }
  }

  // --- allowances, limits, flags and holds ---------------------------------------

  /**
   * What this person or company may use here, which flags are on and whether
   * anything holds them. For the path that creates something: an answer is
   * reused inside the window the service gave, and when the service cannot be
   * reached this throws rather than guess.
   */
  async entitlements(
    input: EntitlementsInput,
    nowMs: number = Date.now(),
  ): Promise<EntitlementsResult> {
    const cached = this.entitlementAnswers.get(input, nowMs);
    if (cached !== undefined) return cached;
    const answer = await this.post<EntitlementsResult>("/api/v1/apps/entitlements", input);
    this.entitlementAnswers.set(input, answer, nowMs);
    return answer;
  }

  /**
   * The same question on a path that only shows things. In an outage it serves
   * what it held for up to `GRACE_CEILING_SECONDS` past its window, and past
   * that answers closed: every flag off, no allowance known, nothing withdrawn.
   * It never throws for an outage; a refusal the service gave still throws.
   */
  async entitlementsForRead(
    input: EntitlementsInput,
    nowMs: number = Date.now(),
  ): Promise<EntitlementsReadResolution> {
    const cached = this.entitlementAnswers.get(input, nowMs);
    if (cached !== undefined) return { answer: cached, from: "cache" };

    const closed = (error: Error): EntitlementsReadResolution => {
      const held = this.entitlementAnswers.getStale(input, nowMs);
      return held === undefined
        ? { answer: closedEntitlements(), from: "closed", outage: { error, staleSeconds: 0 } }
        : {
            answer: held.answer,
            from: "grace",
            outage: { error, staleSeconds: held.staleSeconds },
          };
    };

    if (
      this.outageSinceMs !== undefined &&
      nowMs - this.outageSinceMs < OUTAGE_RETRY_SECONDS * 1000
    ) {
      return closed(this.lastOutage ?? new Error("unreachable"));
    }
    try {
      const answer = await this.post<EntitlementsResult>("/api/v1/apps/entitlements", input);
      this.entitlementAnswers.set(input, answer, nowMs);
      return { answer, from: "service" };
    } catch (error) {
      if (!isOutage(error)) throw error;
      this.outageSinceMs = nowMs;
      this.lastOutage = error as Error;
      return closed(error as Error);
    }
  }

  /** Ask for more than the default, for somebody who asked inside the product. */
  async requestAllowance(input: {
    subject: string;
    org?: string;
    key: string;
    requestedValue: number | null;
    reason: string;
  }): Promise<{ id: string }> {
    return this.post<{ id: string }>("/api/v1/apps/allowance-requests", input);
  }

  /**
   * Replace the allowances this application publishes.
   *
   * Call it at start-up, like `publishRoles`, with the limits the product used
   * to hard-code and today's numbers as their defaults. The definition then
   * exists before the first person asks, so moving a limit onto Identity needs
   * no staff step before the deploy.
   *
   * The product owns each key's kind, label, unit, default and window; staff
   * keep the grants beyond it, whether it is billable and whether it is
   * retired. A key left out is withdrawn: it keeps answering, its grants stay,
   * and the answer counts them. A key's kind never changes; the service
   * refuses the whole publish rather than reread every grant under a new one.
   */
  async publishAllowances(allowances: AllowanceDeclaration[]): Promise<PublishAllowancesResult> {
    return this.put<PublishAllowancesResult>("/api/v1/apps/allowances", { allowances });
  }

  /** The allowances this application currently publishes, as the service holds them. */
  async publishedAllowances(): Promise<AllowanceDeclaration[]> {
    const answer = await this.get<{ allowances: AllowanceDeclaration[] }>(
      "/api/v1/apps/allowances",
    );
    return answer.allowances;
  }

  /**
   * Share one object with one person or team, as a relationship tuple.
   *
   * Refused with a 409 where the company has fine grained access off for this
   * application, or the relation is not shareable. A cached `check` answer
   * about that person and object is dropped, so the next one asks.
   */
  async writeTuple(input: TupleInput): Promise<void> {
    await this.put<undefined>("/api/v1/apps/tuples", input);
    if (input.subject !== undefined) this.checks.forgetSubject(input.subject);
  }

  /** Take one back, which is never refused for being off. */
  async removeTuple(input: TupleInput): Promise<void> {
    await this.call<undefined>("DELETE", "/api/v1/apps/tuples", input);
    if (input.subject !== undefined) this.checks.forgetSubject(input.subject);
  }

  /**
   * Ask the service, ignoring anything cached.
   *
   * For the few places that genuinely cannot accept a cached answer: an action
   * that is about to change somebody's access, or a step-up check. Everything
   * else should call `resolve`.
   */
  async introspect(token: string): Promise<Introspection> {
    const answer = await this.post<Introspection>("/api/v1/sessions/introspect", { token });
    // Reached it, so whatever was believed about an outage is over. Recorded
    // here rather than in `resolveForRead` so that any successful call clears
    // it, including one made by a privileged route that never consults it.
    this.outageSinceMs = undefined;
    return answer;
  }

  /**
   * What introspection says about one of your subjects, with no session: for
   * reconciling somebody who only reaches you with a token you issued. A
   * `native` application only.
   *
   * Never cached. `active: false` is somebody suspended or disabled. A subject
   * this application does not hold throws with status 404: do not read that as
   * the person having left, which is what `deprovisions()` says.
   *
   * It carries no session fields, and the company rules that judge a session
   * (its own sign-in, addresses, countries, sign-in age) are not applied.
   */
  async subjectFacts(subject: string): Promise<Introspection> {
    return this.get<Introspection>(`/api/v1/apps/subjects/${encodeURIComponent(subject)}`);
  }

  // --- saying what this application understands ----------------------------

  /**
   * Replace the roles this application publishes.
   *
   * The list an organisation owner is offered when they give somebody this
   * product. Publishing it from here rather than having an operator type it is
   * the whole point: the vocabulary comes from the thing it describes, so it is
   * accurate on the day it is deployed rather than on the day somebody last
   * remembered.
   *
   * Call it once at start-up. It replaces rather than merges, because a merge
   * would mean a role could never be withdrawn.
   *
   * **A key and a label, and never a permission.** The service stores the key
   * and hands it back on introspection; what it permits is decided here. The
   * label and the summary are for the person choosing on that screen.
   *
   * Withdrawing a role does not revoke anybody: the answer names the grants
   * still holding it, and that is a line worth putting in a deploy log.
   */
  async publishRoles(roles: RoleDescriptor[]): Promise<PublishRolesResult> {
    return this.put<PublishRolesResult>("/api/v1/apps/roles", { roles });
  }

  /** What this application currently publishes, as the service holds it. */
  async publishedRoles(): Promise<RoleDescriptor[]> {
    const answer = await this.get<{ roles: RoleDescriptor[] }>("/api/v1/apps/roles");
    return answer.roles;
  }

  /**
   * Replace what this application says somebody may do in it.
   *
   * The scopes an MCP host may ask for here, each with the sentence the
   * consent screen shows. Replaced rather than merged, like roles; a withdrawn
   * key is reported against the live grants that still carry it and taken from
   * nobody.
   */
  async publishPermissions(permissions: PermissionDescriptor[]): Promise<PublishPermissionsResult> {
    return this.put<PublishPermissionsResult>("/api/v1/apps/permissions", { permissions });
  }

  /** The permissions this application currently publishes, as the service holds them. */
  async publishedPermissions(): Promise<PermissionDescriptor[]> {
    const answer = await this.get<{ permissions: PermissionDescriptor[] }>(
      "/api/v1/apps/permissions",
    );
    return answer.permissions;
  }

  // --- the sweep, for the people who never come back -----------------------

  /**
   * Who this application should no longer be treating as a user.
   *
   * The gap revalidation leaves. `resolve` is correct for everybody who signs
   * in, because they are asked about within the window. Somebody who has not
   * signed in since March is never asked about, so an account disabled in the
   * service sits active here until something looks, and this is the something.
   *
   * Run it on a schedule rather than on a request. Weekly is enough, which is
   * also what the service treats as current when it reports whether an
   * application is sweeping at all.
   *
   * At least once: the entry on the page boundary is re-sent rather than
   * skipped, so deprovisioning has to be safe to repeat, which it is when it is
   * written as "make sure this person is not active" rather than as a delta.
   */
  async deprovisions(options: { since?: string; limit?: number } = {}): Promise<DeprovisionPage> {
    const query = new URLSearchParams();
    if (options.since !== undefined) query.set("since", options.since);
    if (options.limit !== undefined) query.set("limit", String(options.limit));
    const suffix = query.size === 0 ? "" : `?${query.toString()}`;
    return this.get<DeprovisionPage>(`/api/v1/apps/deprovisions${suffix}`);
  }

  /**
   * Whose cached name or address this application is now holding wrongly.
   *
   * The sweep above is about people to stop holding. This is about people to
   * keep holding differently, and it closes the same gap one step in:
   * `resolve` refreshes somebody's facts when they sign in, so anybody who
   * signs in is current. Somebody who has not signed in since March keeps
   * whatever name they had then, on every screen this application renders.
   *
   * Run it on the same schedule as the sweep, and write each entry over the
   * local row as it stands. The entry is current state rather than a delta, so
   * replaying one is safe, which is what makes the at-least-once boundary
   * harmless here too.
   *
   * **A `managed` or `native` application only.** This carries the name and the
   * address themselves, which is the disclosure `introspect` gates, so an
   * `external` application is refused. An OpenID Connect client receives these
   * claims from the provider on each sign-in instead, which is the same job by
   * the mechanism it already has.
   */
  async profileChanges(
    options: { since?: string; limit?: number } = {},
  ): Promise<ProfileChangePage> {
    const query = new URLSearchParams();
    if (options.since !== undefined) query.set("since", options.since);
    if (options.limit !== undefined) query.set("limit", String(options.limit));
    const suffix = query.size === 0 ? "" : `?${query.toString()}`;
    return this.get<ProfileChangePage>(`/api/v1/apps/profile-changes${suffix}`);
  }

  /**
   * Say what the sweep found and did.
   *
   * Optional to the protocol and the half that makes drift visible. The service
   * knows how many people it says are no longer active; it cannot know how many
   * this application still holds, so an operator looking at the registry sees
   * one number and no way to tell whether anything acted on it. Reporting turns
   * that into a comparison.
   */
  async reportSweep(report: { holding: number; deprovisioned: number }): Promise<void> {
    await this.post<void>("/api/v1/apps/swept", report);
  }

  // --- linked scopes ---------------------------------------------------------

  /**
   * Link one of your scopes to a company or a group, with its owner's own
   * session. A `native` application only.
   *
   * Check on your side that the person owns your scope; the service checks on
   * its side that they own the company, and wants a sign-in inside the last
   * five minutes. A 403 says which of those is missing, a 409 that the scope or
   * your `reference` is already linked.
   */
  async createScopeLink(input: {
    token: string;
    kind: ScopeLinkKind;
    scopeId: string;
    reference: string;
  }): Promise<ScopeLink> {
    return this.post<ScopeLink>("/api/v1/apps/scope-links", input);
  }

  /** Your active links. */
  async scopeLinks(options: { cursor?: string; limit?: number } = {}): Promise<ScopeLinkPage> {
    return this.get<ScopeLinkPage>(`/api/v1/apps/scope-links${queryOf(options)}`);
  }

  /** End one of your links. Repeating it is safe. */
  async endScopeLink(linkId: string): Promise<ScopeLink> {
    return this.post<ScopeLink>(`/api/v1/apps/scope-links/${encodeURIComponent(linkId)}/end`, {});
  }

  /**
   * Everybody in one linked scope, for the first read and a periodic
   * reconciliation.
   *
   * An ended link throws with status 410 rather than answering with nobody, so
   * a reconciliation cannot mistake it for everybody having left.
   */
  async scopeRoster(
    linkId: string,
    options: { cursor?: string; limit?: number } = {},
  ): Promise<ScopeRoster> {
    return this.get<ScopeRoster>(
      `/api/v1/apps/scope-links/${encodeURIComponent(linkId)}/roster${queryOf(options)}`,
    );
  }

  /**
   * What moved in your linked scopes: who joined, changed or left, and links
   * renamed or ended.
   *
   * Poll it every minute and whenever `handleNudge` says `membershipChanged`.
   * Apply an entry as current state, keep `cursor`, and come straight back
   * while `more` is true.
   */
  async membershipChanges(
    options: { since?: string; limit?: number } = {},
  ): Promise<MembershipChangePage> {
    return this.get<MembershipChangePage>(`/api/v1/apps/membership-changes${queryOf(options)}`);
  }

  // --- signing people up and in --------------------------------------------

  async signUp(input: SignUpInput): Promise<AppSession> {
    return this.post<AppSession>("/api/v1/apps/sign-up", input);
  }

  async signIn(input: SignInInput): Promise<AppSession> {
    return this.post<AppSession>("/api/v1/apps/sign-in", input);
  }

  /** GPlatform Identity's terms for the person behind this session, for your accept screen. */
  async terms(token: string): Promise<TermsView> {
    return this.post<TermsView>("/api/v1/apps/terms", { token });
  }

  /**
   * Record that the person accepted. Call it only when they pressed accept on a
   * screen that linked both documents of `terms`.
   */
  async acceptTerms(token: string): Promise<TermsView> {
    const view = await this.post<TermsView>("/api/v1/apps/terms/accept", {
      token,
      acceptTerms: true,
    });
    // The cached answer still says they have not.
    this.cache.forget(token);
    return view;
  }

  /**
   * Forget a token locally.
   *
   * Not a sign-out: ending the session is the service's business and this
   * application is one of the places that session reaches. Call it after a
   * sign-out so the last cached answer does not outlive it by up to the window.
   */
  forget(token: string): void {
    this.cache.forget(token);
  }

  // --- providers ------------------------------------------------------------

  /** What this application's sign-in screen may offer: the family's and its own. */
  async providers(): Promise<OfferedProvider[]> {
    return this.get<OfferedProvider[]>("/api/v1/apps/oauth/providers");
  }

  /**
   * Begin a provider sign-in. Send the browser to `authorizeUrl`.
   *
   * `returnTo` must be one of the addresses registered for this application,
   * compared on origin and path, or the service refuses. It is where the
   * browser comes back carrying a handoff code.
   */
  async startProviderSignIn(slug: string, returnTo?: string): Promise<ProviderRedirect> {
    return this.post<ProviderRedirect>(
      `/api/v1/apps/oauth/${encodeURIComponent(slug)}/start`,
      returnTo === undefined ? {} : { returnTo },
    );
  }

  /**
   * Exchange the handoff code the browser carried back.
   *
   * On this side, holding the secret, so the session token never travels
   * through a query string.
   */
  async completeProvider(code: string): Promise<ProviderOutcome> {
    return this.post<ProviderOutcome>("/api/v1/apps/oauth/complete", { code });
  }

  // --- the hosted sign-in ---------------------------------------------------

  /**
   * Sign somebody in on GPlatform Identity's own pages, where their passkey works.
   * Makes no call: send the browser to `url`, and keep `state` and
   * `codeVerifier` against it until it comes back.
   *
   * `returnTo` must be one of this application's registered addresses,
   * exactly. The browser comes back to it with `code` and `state`, or with
   * `error` and `state`. `maxAgeSeconds` asks the person to sign in again
   * when their last sign-in is older.
   */
  startHostedSignIn(returnTo: string, maxAgeSeconds?: number): HostedSignInStart {
    return hostedSignIn(this.baseUrl, this.options.appSlug, returnTo, maxAgeSeconds);
  }

  /**
   * Exchange the code the browser brought back for a session of this
   * application's own. Single use and two minutes long; check the state first
   * with `verifyState`. Pass the `maxAgeSeconds` the sign-in was started with:
   * the service refuses an older sign-in even if the browser dropped it.
   */
  async completeHostedSignIn(input: HostedSignInInput): Promise<HostedSession> {
    const { maxAgeSeconds, ...rest } = input;
    return this.post<HostedSession>(
      "/api/v1/apps/handoff/complete",
      maxAgeSeconds === undefined ? rest : { ...rest, maxAge: maxAgeSeconds },
    );
  }

  // --- a company's own sign-in -----------------------------------------------

  /** Whether this address signs in through its company's own provider. */
  async routeSignIn(email: string): Promise<CompanyRoute> {
    return this.post<CompanyRoute>("/api/v1/apps/connections/route", { address: email });
  }

  /**
   * Begin a sign-in at a company's own provider. Send the browser to
   * `authorizeUrl`.
   *
   * `returnTo` must be one of the addresses registered for this application,
   * compared on origin and path. The browser comes back there with `?code=`, or
   * `?error=` when the person turned back at the provider. Put a value of your
   * own in its query, keep the same value in a cookie, and refuse an answer
   * where the two differ: without that, somebody can sign a visitor in as
   * themselves.
   */
  async startCompanySignIn(slug: string, returnTo: string): Promise<ProviderRedirect> {
    return this.post<ProviderRedirect>(
      `/api/v1/apps/connections/${encodeURIComponent(slug)}/start`,
      { returnTo },
    );
  }

  /**
   * Exchange the handoff code the browser carried back, within two minutes.
   * A refusal throws an `IdentityError` whose body carries a `CompanyRefusal`.
   */
  async completeCompanySignIn(code: string): Promise<CompanyOutcome> {
    return this.post<CompanyOutcome>("/api/v1/apps/connections/complete", { code });
  }

  // --- GPlatform Integrate's app link ---------------------------------------

  /**
   * A token proving this application to GPlatform Integrate's app link: the
   * token endpoint's client credentials grant, with this application's own
   * secret, for the link's resource and nothing else.
   *
   * Five minutes long. Ask for one for every stream the application opens to
   * the link and every declaration it publishes, rather than keeping one: the
   * link checks it when the stream opens, and a stream outlives the token.
   * Integrate never sees the secret; it checks the token against the keys this
   * service publishes.
   */
  async linkToken(nowMs: number = Date.now()): Promise<LinkToken> {
    return this.machineToken(LINK_RESOURCE, nowMs);
  }

  /**
   * The same token for Billing's machine door, where this product reads its
   * own plan: Billing is its audience, so it is never good at
   * the link. Only a product of tier `native` is given one. Five minutes long;
   * ask again rather than keeping one.
   */
  async billingToken(nowMs: number = Date.now()): Promise<LinkToken> {
    return this.machineToken(BILLING_RESOURCE, nowMs);
  }

  /** The client credentials grant, with this application's own secret, for one of the two resources. */
  private async machineToken(resource: string, nowMs: number): Promise<LinkToken> {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, this.timeoutMs);

    try {
      // Both halves form-encoded inside Basic, per RFC 6749 section 2.3.1.
      const basic = Buffer.from(
        `${encodeURIComponent(this.options.appSlug)}:${encodeURIComponent(this.options.appSecret)}`,
        "utf8",
      ).toString("base64");
      const response = await this.fetchImpl(`${this.baseUrl}${TOKEN_PATH}`, {
        method: "POST",
        headers: {
          accept: "application/json",
          authorization: `Basic ${basic}`,
          "content-type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({ grant_type: "client_credentials", resource }).toString(),
        signal: controller.signal,
      });

      const text = await response.text();
      const parsed: unknown = text === "" ? undefined : safeParse(text);
      if (!response.ok) {
        throw new IdentityError(response.status, sentenceFrom(parsed, response.status), parsed);
      }
      const answer = (typeof parsed === "object" && parsed !== null ? parsed : {}) as Record<
        string,
        unknown
      >;
      const token = answer["access_token"];
      const expiresIn = answer["expires_in"];
      if (typeof token !== "string" || token === "" || typeof expiresIn !== "number") {
        throw new IdentityError(
          response.status,
          "GPlatform Identity answered without a token",
          parsed,
        );
      }
      return { token, expiresAtMs: nowMs + expiresIn * 1000 };
    } finally {
      clearTimeout(timer);
    }
  }

  // --- being told about a revocation ---------------------------------------

  /**
   * Check an inbound nudge and drop what it names.
   *
   * Mount this on the endpoint registered as the application's
   * `revocationEndpoint`. Answer 200 when `ok` is true and 401 otherwise: the
   * service retries a few times and then gives up, which is correct, because
   * the interval is the guarantee and this is only the fast path.
   *
   * A `profile` nudge ends nothing. It drops the cached introspection answers
   * for that person, which carry the address it moved, and leaves the check
   * answers alone, because what somebody may do has not changed. `profileChanged`
   * comes back true so the receiver can run `profileChanges()` now; the nudge
   * names a subject and nothing else, and the new name comes from the feed.
   *
   * A `membership` nudge says somebody moved in a linked scope. It drops what
   * is cached about them and `membershipChanged` comes back true, so the
   * receiver can run `membershipChanges()` now.
   *
   * The raw body is required rather than a parsed one. A signature is over
   * bytes, and re-serialising an object produces different bytes for the same
   * message often enough that it is the usual reason a receiver refuses
   * everything.
   */
  handleNudge(
    rawBody: string,
    headers: Record<string, string | string[] | undefined>,
    nowSeconds?: number,
  ): NudgeVerification & {
    dropped?: number;
    profileChanged?: boolean;
    membershipChanged?: boolean;
  } {
    const secrets = [this.options.appSecret];
    if (this.options.previousAppSecret !== undefined) {
      secrets.push(this.options.previousAppSecret);
    }

    const verification = verifyNudge({
      body: rawBody,
      secrets,
      signature: header(headers, NUDGE_SIGNATURE_HEADER),
      timestamp: header(headers, NUDGE_TIMESTAMP_HEADER),
      nonce: header(headers, NUDGE_NONCE_HEADER),
      ...(nowSeconds === undefined ? {} : { now: nowSeconds }),
    });
    if (!verification.ok) return verification;

    const subject = verification.payload.subject;
    if (verification.payload.scope === "profile") {
      return { ...verification, dropped: this.cache.forgetSubject(subject), profileChanged: true };
    }
    // Check answers about the same person go too: a revocation says what they
    // could do has changed, and a cached "allowed" is exactly what it changed.
    const dropped = this.cache.forgetSubject(subject) + this.checks.forgetSubject(subject);
    return verification.payload.scope === "membership"
      ? { ...verification, dropped, membershipChanged: true }
      : { ...verification, dropped };
  }

  // --- the wire -------------------------------------------------------------

  private async get<T>(path: string): Promise<T> {
    return this.call<T>("GET", path, undefined);
  }

  private async put<T>(path: string, body: unknown): Promise<T> {
    return this.call<T>("PUT", path, body);
  }

  private async post<T>(path: string, body: unknown): Promise<T> {
    return this.call<T>("POST", path, body);
  }

  private async call<T>(method: string, path: string, body: unknown): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, this.timeoutMs);

    try {
      const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method,
        headers: {
          accept: "application/json",
          // An identifier in a header and a rotating secret as the bearer.
          "x-gpsso-app": this.options.appSlug,
          authorization: `Bearer ${this.options.appSecret}`,
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: controller.signal,
      });

      const text = await response.text();
      const parsed: unknown = text === "" ? undefined : safeParse(text);

      if (!response.ok) {
        throw new IdentityError(response.status, sentenceFrom(parsed, response.status), parsed);
      }
      return parsed as T;
    } finally {
      clearTimeout(timer);
    }
  }
}

export function createIdentityClient(options: IdentityClientOptions): IdentityClient {
  return new IdentityClient(options);
}

/** The options that were given, as a query string. */
function queryOf(options: Record<string, string | number | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(options)) {
    if (value !== undefined) query.set(key, String(value));
  }
  return query.size === 0 ? "" : `?${query.toString()}`;
}

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/**
 * The service's own sentence, when it gave one.
 *
 * Its refusals are written to be read by a person, and flattening them into
 * "sign-in failed" throws away the only useful part. Nest answers with
 * `message`; the OIDC surface answers with `error_description`.
 */
function sentenceFrom(body: unknown, status: number): string {
  if (typeof body === "object" && body !== null) {
    const record = body as Record<string, unknown>;
    const message = record["message"] ?? record["error_description"] ?? record["error"];
    if (typeof message === "string") return message;
    if (Array.isArray(message) && typeof message[0] === "string") return message[0];
  }
  return `GPlatform Identity answered ${String(status)}`;
}

function header(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  // Node lower-cases inbound header names; a framework that does not is the
  // reason this looks for both.
  const value = headers[name] ?? headers[name.toLowerCase()] ?? headers[name.toUpperCase()];
  const one = Array.isArray(value) ? value[0] : value;
  return one === undefined || one === "" ? undefined : one;
}
