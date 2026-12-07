/**
 * What crosses the wire between a product and GPlatform Billing.
 *
 * Billing validates a declaration strictly, so only the fields below are sent.
 * Its answers are read tolerantly: a field Billing adds later is dropped rather
 * than refused, so a product on an older client keeps working. An answer
 * without a field this client reads is treated as no answer at all.
 */

export interface DeclaredFeature {
  /** Lower case, starting with a letter: a-z 0-9 _ . : - */
  key: string;
  description?: string;
}

/** A limit that refills each period (`allowance`) or a standing `ceiling`. */
export type DeclaredLimit =
  | { key: string; kind: "allowance"; period: "monthly" | "yearly"; description?: string }
  | { key: string; kind: "ceiling"; description?: string };

/**
 * Everything a plan of the product can state. It replaces what Billing held: a
 * key left out is gone.
 */
export interface AppDeclaration {
  /** The product's own label for this build, up to 64 characters. */
  version: string;
  /**
   * Whose members a per-member price counts. Null or absent for the company's
   * own members.
   */
  memberScope?: string | null;
  features: readonly DeclaredFeature[];
  limits: readonly DeclaredLimit[];
}

export interface EntitlementLimit {
  limitKey: string;
  kind: "allowance" | "ceiling";
  /** As Billing states it, null included. */
  value: number | null;
}

export interface AppEntitlement {
  appId: string;
  /** The plan key. */
  tier: string;
  features: string[];
  limits: EntitlementLimit[];
}

/**
 * What one company holds of the calling product. `apps` is empty when it holds
 * nothing, and otherwise has the calling product's entry. `version` changes
 * exactly when the rest does.
 */
export interface EntitlementAnswer {
  version: string;
  apps: AppEntitlement[];
}

/** The declaration as Billing takes it, with nothing it would refuse as unknown. */
export function declarationBody(declaration: AppDeclaration): string {
  return JSON.stringify({
    version: declaration.version,
    memberScope: declaration.memberScope ?? null,
    features: declaration.features.map(({ key, description }) => ({ key, description })),
    limits: declaration.limits.map((limit) => ({
      key: limit.key,
      kind: limit.kind,
      ...(limit.kind === "allowance" ? { period: limit.period } : {}),
      description: limit.description,
    })),
  });
}

/** The entitlement in a parsed body, or null when it is not one. */
export function readEntitlement(body: unknown): EntitlementAnswer | null {
  if (!isRecord(body) || typeof body["version"] !== "string" || body["version"] === "") return null;
  const apps = readEach(body["apps"], readApp);
  return apps === null ? null : { version: body["version"], apps };
}

function readApp(value: unknown): AppEntitlement | null {
  if (!isRecord(value)) return null;
  const { appId, tier } = value;
  const features = readEach(value["features"], (one) => (typeof one === "string" ? one : null));
  const limits = readEach(value["limits"], readLimit);
  if (typeof appId !== "string" || typeof tier !== "string") return null;
  return features === null || limits === null ? null : { appId, tier, features, limits };
}

function readLimit(value: unknown): EntitlementLimit | null {
  if (!isRecord(value)) return null;
  const { limitKey, kind, value: amount } = value;
  if (typeof limitKey !== "string") return null;
  if (kind !== "allowance" && kind !== "ceiling") return null;
  if (amount !== null && !Number.isSafeInteger(amount)) return null;
  return { limitKey, kind, value: amount as number | null };
}

/** Every item of an array read, or null when it is no array or one item is unreadable. */
function readEach<T>(value: unknown, read: (item: unknown) => T | null): T[] | null {
  if (!Array.isArray(value)) return null;
  const items: T[] = [];
  for (const item of value) {
    const one = read(item);
    if (one === null) return null;
    items.push(one);
  }
  return items;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
