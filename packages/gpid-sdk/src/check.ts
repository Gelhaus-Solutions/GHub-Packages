/**
 * The check API's client half: may this subject do this, here.
 *
 * Two methods on `IdentityClient` and a cache here, shaped exactly like `resolve`
 * and `resolveForRead` because the availability question is the same one and
 * was already decided in `grace.ts`:
 *
 *   - `check` is for anything that changes something or reveals something. It
 *     reuses a bounded answer for as long as the service said it may and not a
 *     second longer, and when the service cannot be reached it throws. A write
 *     guarded by a guess is the failure this refuses to make.
 *   - `checkForRead` is for a read path. It may serve an answer it already had
 *     for up to `GRACE_CEILING_SECONDS` past its window while the service is
 *     unreachable, and says that it is doing so.
 *
 * A strong check is never cached and never served from grace: it is the caller
 * saying this one has to be true now.
 *
 * The call site reads `allowed`. The reason is for logs; branching on it would
 * be the call site learning how the answer was reached, which is the one thing
 * this API exists to keep out of products.
 */

import { createHash } from "node:crypto";
import { GRACE_CEILING_SECONDS } from "./grace.js";
import type { CheckInput, CheckResult } from "./types.js";

interface Held {
  answer: CheckResult;
  freshUntilMs: number;
}

/** Bounded answers, keyed by a digest of the question, never past their window. */
export class CheckCache {
  private readonly entries = new Map<string, Held>();

  constructor(private readonly maxEntries = 10_000) {}

  get(input: CheckInput, nowMs: number): CheckResult | undefined {
    const held = this.entries.get(keyOf(input));
    return held !== undefined && held.freshUntilMs > nowMs ? held.answer : undefined;
  }

  /** What was held, past its window but inside grace, for a read path during an outage. */
  getStale(
    input: CheckInput,
    nowMs: number,
  ): { answer: CheckResult; staleSeconds: number } | undefined {
    const held = this.entries.get(keyOf(input));
    if (held === undefined) return undefined;
    const late = nowMs - held.freshUntilMs;
    if (late > GRACE_CEILING_SECONDS * 1000) return undefined;
    return { answer: held.answer, staleSeconds: Math.max(0, Math.round(late / 1000)) };
  }

  set(input: CheckInput, answer: CheckResult, nowMs: number): void {
    if (answer.consistency === "strong" || answer.freshForSeconds <= 0) return;
    if (this.entries.size >= this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) this.entries.delete(oldest);
    }
    this.entries.set(keyOf(input), { answer, freshUntilMs: nowMs + answer.freshForSeconds * 1000 });
  }

  /** Forget everything about one subject, which is what a revocation nudge means here too. */
  forgetSubject(subject: string): number {
    let dropped = 0;
    const prefix = `${digest(subject)}:`;
    for (const key of [...this.entries.keys()]) {
      if (key.startsWith(prefix)) {
        this.entries.delete(key);
        dropped += 1;
      }
    }
    return dropped;
  }
}

function keyOf(input: CheckInput): string {
  return `${digest(input.subject)}:${digest(
    JSON.stringify([
      input.permission,
      input.org ?? null,
      input.enterprise ?? null,
      input.object ?? null,
    ]),
  )}`;
}

function digest(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex").slice(0, 32);
}
