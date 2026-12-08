/**
 * The entitlements answer's client half: what this person or
 * company may use here, which flags are on for them and whether anything holds
 * them.
 *
 * The availability rule is the one `grace.ts` states, applied to a question
 * that decides whether something may be made:
 *
 *   - `entitlements` is for the path that creates something. It reuses an
 *     answer for as long as the service said and not a second longer, and when
 *     the service cannot be reached it throws. A new domain created on a guess
 *     is the failure this refuses.
 *   - `entitlementsForRead` is for the path that shows things. It may serve
 *     what it held for up to `GRACE_CEILING_SECONDS` past its window, and past
 *     that, or with nothing held, it answers **closed**: every flag off, no
 *     allowance known, nothing existing withdrawn. A hold last seen stays in
 *     force while it is within grace, and an answer the service gave is never
 *     replaced by an older one.
 *
 * The helpers below read an answer the same way every product should: an absent
 * flag is off, and an absent allowance admits nothing.
 */

import { createHash } from "node:crypto";
import { GRACE_CEILING_SECONDS } from "./grace.js";
import type { EntitlementsInput, EntitlementsResult } from "./types.js";

interface Held {
  answer: EntitlementsResult;
  freshUntilMs: number;
}

/** The answer when nothing could be asked and nothing was held. */
export function closedEntitlements(): EntitlementsResult {
  return {
    hold: null,
    allowances: [],
    flags: {},
    freshForSeconds: 0,
    version: "closed",
    closed: true,
  };
}

/** Whether a flag is on; absent or unknown is off. */
export function flagOn(answer: EntitlementsResult, key: string): boolean {
  return answer.flags[key] === true;
}

/**
 * May one more be made, given how many exist.
 *
 * `used` is what the product counts itself. An account already over a cap keeps
 * what it has and is refused the next one. A hold that suspends admits nothing,
 * one that restricts admits nothing new, and an allowance the answer does not
 * carry admits nothing.
 */
export function allowanceAdmits(
  answer: EntitlementsResult,
  key: string,
  used: number,
  wanted = 1,
): boolean {
  if (answer.hold !== null) return false;
  const found = answer.allowances.find((one) => one.key === key);
  if (found === undefined || found.kind === "floor") return false;
  if (found.kind === "switch") return found.value === 1;
  if (found.value === null) return true;
  return found.value - used >= wanted;
}

/** Answers kept no longer than the service said, never past grace. */
export class EntitlementsCache {
  private readonly entries = new Map<string, Held>();

  constructor(private readonly maxEntries = 10_000) {}

  get(input: EntitlementsInput, nowMs: number): EntitlementsResult | undefined {
    const held = this.entries.get(keyOf(input));
    return held !== undefined && held.freshUntilMs > nowMs ? held.answer : undefined;
  }

  getStale(
    input: EntitlementsInput,
    nowMs: number,
  ): { answer: EntitlementsResult; staleSeconds: number } | undefined {
    const held = this.entries.get(keyOf(input));
    if (held === undefined) return undefined;
    const late = nowMs - held.freshUntilMs;
    if (late > GRACE_CEILING_SECONDS * 1000) return undefined;
    return { answer: held.answer, staleSeconds: Math.max(0, Math.round(late / 1000)) };
  }

  set(input: EntitlementsInput, answer: EntitlementsResult, nowMs: number): void {
    if (answer.freshForSeconds <= 0) return;
    if (this.entries.size >= this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) this.entries.delete(oldest);
    }
    this.entries.set(keyOf(input), { answer, freshUntilMs: nowMs + answer.freshForSeconds * 1000 });
  }

  /** Forget one person's answers, after the product changed something that moves them. */
  forget(subject: string): void {
    for (const key of [...this.entries.keys()]) {
      if (key.startsWith(`${subject}\u0000`)) this.entries.delete(key);
    }
  }
}

function keyOf(input: EntitlementsInput): string {
  return `${input.subject}\u0000${createHash("sha256")
    .update(input.org ?? "")
    .digest("hex")}`;
}
