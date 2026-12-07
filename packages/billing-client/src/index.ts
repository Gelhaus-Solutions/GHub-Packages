/**
 * The client a Gelhaus Solutions product uses to talk to GPlatform Billing:
 * the features and limits the product states, and what a company holds of it.
 */

export {
  BILLING_RESOURCE,
  BillingUnavailable,
  createBillingClient,
  type BillingClient,
  type BillingClientOptions,
  type Entitlement,
  type EntitlementRead,
  type FetchLike,
} from "./client.js";
export type {
  AppDeclaration,
  AppEntitlement,
  DeclaredFeature,
  DeclaredLimit,
  EntitlementAnswer,
  EntitlementLimit,
} from "./wire.js";
