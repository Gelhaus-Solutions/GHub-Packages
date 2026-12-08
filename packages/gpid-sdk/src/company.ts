/**
 * A company's own sign-in, as an application's sign-in screen meets it.
 */

/** The company's sign-in an address belongs to, as a sign-in screen shows it. */
export interface CompanyConnection {
  /** What `startCompanySignIn` takes. */
  slug: string;
  /** The sign-in's own name. */
  displayName: string;
  protocol: "oidc" | "saml";
  /** The company or group behind it, by name. */
  company: string;
  companyKind: "organisation" | "group";
  /** Its logo, or null. */
  logoUrl: string | null;
  /** The path of the same sign-in on GPlatform Identity's own pages. */
  signInPath: string;
}

/**
 * Where an address signs in. The answer depends on the domain alone, so it
 * says nothing about whether an account exists.
 *
 * `required` is whether the company allows its own sign-in only: send the
 * person to it. Otherwise offer it beside your other ways in.
 */
export type CompanyRoute =
  { kind: "connection"; connection: CompanyConnection; required: boolean } | { kind: "none" };

/**
 * What the company's provider's answer turned out to mean.
 *
 * `confirmation_required` is not an error: the address already belongs to an
 * account, a letter went to that mailbox, and nobody is signed in until it is
 * opened and they sign in again. `registered` is true when this sign-in made
 * the account.
 */
export type CompanyOutcome =
  | { kind: "signed_in"; token: string; expiresAt: string; subject: string; registered: boolean }
  | { kind: "confirmation_required"; email: string };

/**
 * Why `completeCompanySignIn` refused somebody the provider vouched for: the
 * `refusal` on the `IdentityError`'s body, at status 403.
 *
 * `another_connection` carries the `slug` of the sign-in to start instead.
 * `two_accounts`: the person has two accounts on the address and one is yours.
 * With both addresses confirmed, GPlatform Identity mails them the offer to join the
 * two.
 */
export interface CompanyRefusal {
  kind:
    | "not_a_member"
    | "suspended"
    | "unidentified"
    | "barred"
    | "another_connection"
    | "two_accounts";
  slug?: string;
  signInPath?: string;
  company?: string;
}
