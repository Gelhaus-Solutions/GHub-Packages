/**
 * The response keys the client trusts (SPEC section 9): the configured pins, until a statement
 * signed by the pinned root names the set. From then on the newest statement is the whole set, so
 * it can retire a configured key. Nothing but a verified statement ever changes it.
 */

import type { KeyObject } from "node:crypto";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import {
  b64uDecode,
  ed25519PublicKey,
  statementRoots,
  verifyKeyStatement,
  type KeyStatementReason,
  type StatementRoot,
} from "@ghub/gmint-protocol";
import { GmintError } from "./errors";

/**
 * The least time between two looks of one kind: an unknown key's look waits a minute after the last
 * one, a look before a request or the daily look a minute after any fetch. So at most two a minute.
 */
const FETCH_EVERY_MS = 60_000;
/** How often to look for a newer statement when no unknown key asks for one. */
const REFRESH_EVERY_MS = 24 * 60 * 60 * 1000;

export interface ServerKeyPinsOptions {
  /** The configured pins. */
  configured: ReadonlyMap<string, KeyObject>;
  /** The pinned CA bundle: its roots are who may sign a statement. */
  ca: Uint8Array;
  instance: string;
  /** Where the newest verified statement is kept. */
  file?: string;
  /** The statement GMint serves, or null when it has none. */
  fetch: () => Promise<string | null>;
  onChange?: (kids: string[], seq: number) => void;
  onError?: (e: GmintError) => void;
}

/** The configured pins: kid to b64url raw Ed25519 public key. */
export function parsePins(pins: Record<string, string>): Map<string, KeyObject> {
  const out = new Map<string, KeyObject>();
  for (const [kid, raw] of Object.entries(pins)) {
    const bytes = b64uDecode(raw);
    if (!bytes || bytes.length !== 32)
      throw new GmintError("bad_request", `server key ${kid} is not a raw Ed25519 key`);
    out.set(kid, ed25519PublicKey(bytes));
  }
  if (out.size === 0)
    throw new GmintError("bad_request", "at least one pinned server key is required");
  return out;
}

export class ServerKeyPins {
  private readonly roots: StatementRoot[];
  private held: { seq: number; keys: Map<string, KeyObject> } | null = null;
  private fetching: { forUnknownKey: boolean; done: Promise<void> } | null = null;
  /** The last fetch of either kind. */
  private triedAt = Number.NEGATIVE_INFINITY;
  /** The last fetch for an unknown key. */
  private learnedAt = Number.NEGATIVE_INFINITY;
  private refreshedAt = Number.NEGATIVE_INFINITY;

  constructor(private readonly o: ServerKeyPinsOptions) {
    this.roots = statementRoots(o.ca);
    this.load();
  }

  /** False when the CA bundle has no root that could sign a statement. */
  get followsRotations(): boolean {
    return this.roots.length > 0;
  }

  readonly get = (kid: string): KeyObject | undefined =>
    (this.held?.keys ?? this.o.configured).get(kid);

  /**
   * Looks for a newer statement, after an answer signed by an unknown key. Concurrent callers share
   * one fetch, and none is made within a minute of the last such look. The look before a request
   * does not count: GMint may have rotated since. Never rejects.
   */
  learn(): Promise<void> {
    if (!this.followsRotations) return Promise.resolve();
    if (this.fetching)
      // A look that began before this answer came may predate the rotation that signed it.
      return this.fetching.forUnknownKey
        ? this.fetching.done
        : this.fetching.done.then(() => this.learn());
    if (Date.now() - this.learnedAt < FETCH_EVERY_MS) return Promise.resolve();
    this.learnedAt = Date.now();
    return this.start(true);
  }

  /**
   * Before a request while no statement is held: the configured pins are trusted only once GMint
   * was asked for one, so a key it retired is refused from the first answer. A listener that serves
   * none is asked again after a day. A look that fails leaves the pins in force. Never rejects.
   */
  ready(): Promise<void> {
    return this.held ? Promise.resolve() : this.refreshIfDue();
  }

  /** The daily look, so a retired key is dropped by a client that never sees a new one. */
  refreshIfDue(): Promise<void> {
    if (Date.now() - this.refreshedAt < REFRESH_EVERY_MS) return Promise.resolve();
    return this.look();
  }

  /** A look no unknown key asked for: none within a minute of any fetch. */
  private look(): Promise<void> {
    if (!this.followsRotations) return Promise.resolve();
    if (this.fetching) return this.fetching.done;
    if (Date.now() - this.triedAt < FETCH_EVERY_MS) return Promise.resolve();
    return this.start(false);
  }

  private start(forUnknownKey: boolean): Promise<void> {
    this.triedAt = Date.now();
    const done = this.fetchOnce().finally(() => (this.fetching = null));
    this.fetching = { forUnknownKey, done };
    return done;
  }

  private async fetchOnce(): Promise<void> {
    try {
      // Another process sharing the file may have fetched it already.
      this.load();
      const jws = await this.o.fetch();
      if (jws !== null) {
        const taken = this.take(jws);
        if (taken !== true && taken !== "statement_stale")
          throw new GmintError("untrusted", `server keys: ${taken}`);
        if (taken === true) this.save(jws);
      }
      this.refreshedAt = Date.now();
    } catch (e) {
      this.report(e);
    }
  }

  /** Adopts a statement that verifies and is newer than the one held, or says why not. */
  private take(jws: string): true | KeyStatementReason {
    const v = verifyKeyStatement(jws, this.context(this.held?.seq));
    if (!v.ok) return v.reason;
    const keys = new Map(
      Object.entries(v.value.keys).map(([kid, raw]) => [kid, ed25519PublicKey(raw)]),
    );
    this.held = { seq: v.value.seq, keys };
    this.o.onChange?.([...keys.keys()], v.value.seq);
    return true;
  }

  private context(after?: number): { roots: StatementRoot[]; instance: string; after?: number } {
    return {
      roots: this.roots,
      instance: this.o.instance,
      ...(after === undefined ? {} : { after }),
    };
  }

  private saved(): string | null {
    if (!this.o.file) return null;
    try {
      return readFileSync(this.o.file, "utf8").trim();
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") this.report(e);
      return null;
    }
  }

  /** The saved statement, verified again: the file is a cache, not a pin. */
  private load(): void {
    if (!this.followsRotations) return;
    const jws = this.saved();
    if (jws === null) return;
    const taken = this.take(jws);
    if (taken !== true && taken !== "statement_stale")
      this.report(new GmintError("untrusted", `server keys: ${this.o.file}: ${taken}`));
  }

  /** Same directory, then rename. A newer statement another process wrote is left in place. */
  private save(jws: string): void {
    if (!this.o.file) return;
    try {
      const there = this.saved();
      if (there !== null && verifyKeyStatement(there, this.context(this.held?.seq)).ok) return;
      const tmp = `${this.o.file}.${process.pid}.tmp`;
      writeFileSync(tmp, `${jws}\n`, { mode: 0o600 });
      renameSync(tmp, this.o.file);
    } catch (e) {
      this.report(e);
    }
  }

  private report(e: unknown): void {
    this.o.onError?.(
      e instanceof GmintError
        ? e
        : new GmintError("transport", `server keys: ${(e as Error).message}`),
    );
  }
}
