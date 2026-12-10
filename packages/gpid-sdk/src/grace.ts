/**
 * What an application does when this service cannot answer.
 *
 * The largest availability decision in the product, and until now it was made
 * five times by accident: the cache expired hard, the client threw on any
 * non-2xx, and what happened next was whatever each application's error handling
 * happened to do. One of them shows a stack trace, one signs everybody out, one
 * retries forever. Nobody chose any of that.
 *
 * **The policy, in one sentence.** Anything that changes something or reveals
 * something refuses immediately; a read path may keep serving an answer it
 * already had, for a bounded time, and is told that it is doing so.
 *
 * The split is by what the request does rather than by what went wrong, because
 * that is the only line an application can actually draw at the call site.
 * `IdentityClient.resolve` is the first half and is unchanged. `resolveForRead` is
 * the second, and it is a different method rather than an option on the first so
 * that the choice is visible in the code that made it.
 *
 * **The numbers are here rather than in each application**, which is the whole
 * point of them being in this package. Widening the guarantee is exactly the
 * kind of change that is invisible until the morning it matters, and a constant
 * five applications share is a change somebody has to make once, in a diff.
 */

import { IdentityError } from "./types.js";

/**
 * How long past its window an answer may still be served on a read path.
 *
 * Five minutes, and the arithmetic is the reason to say it out loud rather than
 * pick a number that felt right. The revocation guarantee is the service's
 * stated window, sixty seconds by default. Grace adds to it: during an outage,
 * a session ended at the worst possible moment keeps working on read paths for
 * up to the window plus this, so six minutes in the default configuration.
 *
 * That is the trade being made, and it is deliberately made in the direction of
 * the read path staying up: refusing every read during an outage takes the whole
 * product down for everybody to close a window that only matters for the
 * handful of people who were locked out in the same minute the service fell
 * over. Anything where that trade is wrong is not a read path and should be
 * calling `resolve`.
 */
export const GRACE_CEILING_SECONDS = 300;

/**
 * How long a failure is believed before the service is tried again.
 *
 * Without this the feature makes an outage worse rather than better: every read
 * would wait out the full request timeout before falling back, so a page that
 * makes three of them takes fifteen seconds to render the thing it was going to
 * render anyway. Inside this window a read path serves what it holds and does
 * not call.
 *
 * Measured from the start of the attempt that failed, so the real gap between
 * attempts is this minus the timeout. Ten seconds against the default five
 * second timeout leaves five, which is often enough to notice a service coming
 * back and rare enough not to be the thing keeping it down.
 *
 * `resolve` never consults it. A privileged route asks every time, because a
 * wrong refusal there is a person locked out of their own account and a slow
 * refusal is only slow.
 */
export const OUTAGE_RETRY_SECONDS = 10;

/**
 * Whether this failure is the service being unable to answer, rather than the
 * service answering no.
 *
 * The distinction the whole policy rests on. A 500, a timeout or a refused
 * connection means nobody knows whether this session is good, and the answer
 * held from a minute ago is the best information anybody has. A 401 means this
 * application's secret is wrong, a 404 means it is asking for something that is
 * not there, and a 400 means it sent nonsense: those are answers, they are
 * correct, and serving a stale success over them would hide a misconfiguration
 * behind a working page until the cache emptied. The second kind is exactly the
 * failure somebody needs to see immediately.
 *
 * 429 counts as an outage. Being told to slow down is not being told the session
 * is bad, and treating it as one would turn a load problem into a sign-out.
 */
export function isOutage(error: unknown): boolean {
  if (error instanceof IdentityError) return error.status >= 500 || error.status === 429;

  // A timeout aborts the fetch, and a refused connection or a DNS failure never
  // reaches a status at all. Neither is an answer.
  return error instanceof Error;
}
