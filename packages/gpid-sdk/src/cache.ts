/**
 * The revalidation window, kept honestly.
 *
 * This is the smallest file in the package and the one with the most riding on
 * it. The service's promise is that a lockdown is effective everywhere within
 * `revalidateWithin` seconds even if every push nudge is dropped, and that
 * promise is only true if every application actually re-asks that often. An
 * application that caches for a minute because a minute felt right, or that
 * caches an answer until the session's own expiry, has silently turned a sixty
 * second guarantee into a twelve hour one.
 *
 * So the window is never the caller's to choose. It comes from the answer, it
 * is applied here, and there is no option to extend it. A caller who wants less
 * caching passes zero; a caller who wants more cannot have it.
 *
 * **An entry outlives its window without extending it.** A read path may serve
 * an answer for a bounded time after the window closes, but only while this
 * service cannot answer at all, and `get` never returns one: that is what
 * `getStale` is for, and the two are separate methods so that no caller reaches
 * the second by accident. The window is still the window. What is held past it
 * is held for an outage and is labelled as such the whole way up.
 *
 * Keyed by a digest of the token rather than the token, so a heap dump of an
 * application process does not hand over a working session for every person
 * currently using it.
 */

import { createHash } from "node:crypto";
import { GRACE_CEILING_SECONDS } from "./grace.js";
import type { Introspection } from "./types.js";

interface Entry {
  answer: Introspection;
  expiresAtMs: number;
  /** When it stops being servable even to an outage. */
  graceUntilMs: number;
  /** So a nudge can drop exactly the people it names. */
  subject: string | undefined;
}

/** A held answer, and how far past its window it is. */
export interface StaleAnswer {
  answer: Introspection;
  staleSeconds: number;
}

export class IntrospectionCache {
  private readonly entries = new Map<string, Entry>();

  constructor(
    /**
     * A ceiling in seconds, for an application that wants to re-ask more often
     * than the service requires. It can only shorten the window: the service's
     * number is the promise and this cannot lengthen it.
     */
    private readonly maxSeconds: number = Number.POSITIVE_INFINITY,
    /**
     * A ceiling in seconds on the grace an outage gets. Like the one above it,
     * this can only shorten: passing zero switches grace off entirely, which is
     * what an application that would rather refuse than serve a stale answer
     * should do.
     */
    private readonly graceSeconds: number = GRACE_CEILING_SECONDS,
  ) {}

  /** A fresh answer, inside the window the service stated. Never a stale one. */
  get(token: string, nowMs: number = Date.now()): Introspection | undefined {
    const entry = this.entries.get(key(token));
    if (entry === undefined) return undefined;
    if (entry.expiresAtMs <= nowMs) {
      // Dropped only once it is past grace as well. Until then it is still
      // worth something to a read path during an outage, and this method still
      // says no, which is the property that keeps the window honest.
      if (entry.graceUntilMs <= nowMs) this.entries.delete(key(token));
      return undefined;
    }
    return entry.answer;
  }

  /**
   * An answer past its window but inside its grace, for a read path during an
   * outage.
   *
   * Two things it refuses to hand back, and both matter more than the grace
   * does. An answer past its own `expiresAt` is a session that has ended by the
   * clock rather than by anybody's decision, and no outage makes that session
   * live again. And an answer past the grace ceiling is gone, which is what
   * bounds the whole policy.
   */
  getStale(token: string, nowMs: number = Date.now()): StaleAnswer | undefined {
    const entry = this.entries.get(key(token));
    if (entry === undefined) return undefined;
    if (entry.expiresAtMs > nowMs) return undefined;
    if (entry.graceUntilMs <= nowMs) {
      this.entries.delete(key(token));
      return undefined;
    }

    const ends = entry.answer.expiresAt;
    if (ends !== undefined && Date.parse(ends) <= nowMs) {
      this.entries.delete(key(token));
      return undefined;
    }

    return {
      answer: entry.answer,
      staleSeconds: Math.floor((nowMs - entry.expiresAtMs) / 1000),
    };
  }

  set(token: string, answer: Introspection, nowMs: number = Date.now()): void {
    const seconds = Math.max(0, Math.min(answer.revalidateWithin, this.maxSeconds));
    // An application that asked for no caching gets no grace either. It said it
    // wants to ask every time, and an outage is not the moment to decide it
    // meant something else.
    if (seconds === 0) return;
    const expiresAtMs = nowMs + seconds * 1000;
    this.entries.set(key(token), {
      answer,
      expiresAtMs,
      graceUntilMs: expiresAtMs + Math.max(0, this.graceSeconds) * 1000,
      subject: answer.subject,
    });
  }

  /** One session ended, or one token signed out. */
  forget(token: string): void {
    this.entries.delete(key(token));
  }

  /**
   * A nudge arrived about this person.
   *
   * Everything held for that subject goes, which is one person's sessions in
   * this application and nobody else's. Returns how many were dropped, so a
   * receiver can log something true.
   */
  forgetSubject(subject: string): number {
    let dropped = 0;
    for (const [id, entry] of this.entries) {
      if (entry.subject !== subject) continue;
      this.entries.delete(id);
      dropped += 1;
    }
    return dropped;
  }

  clear(): void {
    this.entries.clear();
  }

  /**
   * Drop what has expired.
   *
   * Past grace rather than past the window, because an entry between the two is
   * still what a read path would serve if this service fell over in the next
   * second.
   *
   * Entries are also dropped on read, so this is only for a process that holds
   * many sessions and reads few of them. Nothing calls it automatically: a
   * timer inside a library is a timer an application cannot see.
   */
  prune(nowMs: number = Date.now()): number {
    let dropped = 0;
    for (const [id, entry] of this.entries) {
      if (entry.graceUntilMs > nowMs) continue;
      this.entries.delete(id);
      dropped += 1;
    }
    return dropped;
  }

  get size(): number {
    return this.entries.size;
  }
}

/** sha256, so the map holds no working session token. */
function key(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}
