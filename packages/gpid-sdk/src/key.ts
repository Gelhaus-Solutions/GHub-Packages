/**
 * A key's limits, applied where the request is.
 *
 * When a machine calls with a key GPlatform Integrate manages, the service
 * narrows it to the key's apps and permissions as it introspects, and hands the
 * rest back on `serviceAccount.key`: the addresses it may be used from, the ways
 * it may call, and the API version it is pinned to. It cannot apply those
 * itself. Its answer is cached per token for `revalidateWithin` and that one
 * answer serves every request in the window, from wherever each came, so a key
 * limited to one office's network works from anywhere until the application
 * holding the request applies the limit. This is that.
 *
 * Integrate decides a call with the same rules in the same order (the way it
 * calls, the permission, the address, the version: `checkCall` in its
 * machine access), so a refusal reads the same wherever it happens.
 */

import { BlockList, isIP } from "node:net";
import type { Introspection } from "./types.js";

/** Why a key may not make this call. Refuse with it as it stands. */
export type KeyRefusal =
  "surface_not_allowed" | "permission_not_allowed" | "address_not_allowed" | "version_not_allowed";

/** One request made with a key, as the application holding it sees it. */
export interface KeyCall {
  /**
   * Where the request came from: the socket's address, or what a proxy this
   * application trusts says. Not optional, so a call site has to decide which:
   * a key with an address limit refuses a request with no address.
   */
  address: string | null | undefined;
  /** How it is calling: rest, graphql, batches, events, mcp or delta. */
  surface: string;
  /** The permission the operation needs, where it needs one. */
  permission?: string;
  /** The dated API version the request names, where it names one. */
  version?: string;
}

/**
 * The first of a key's limits this request breaks, or null.
 *
 * Call it on every request a machine makes, after `resolve` said the answer is
 * active, and refuse with the code it returns. Null means the key allows this,
 * or that there is no key to apply (a person, an installation, a service
 * account's token made without one). It never says the session is active.
 *
 * A request that names no version is not refused by a pin: it is answered in
 * the pinned version, which is the application's to choose.
 */
export function keyRefusal(introspection: Introspection, call: KeyCall): KeyRefusal | null {
  const key = introspection.serviceAccount?.key;
  if (key === undefined) return null;
  if (!key.surfaces.includes(call.surface)) return "surface_not_allowed";
  if (call.permission !== undefined && !key.permissions.includes(call.permission)) {
    return "permission_not_allowed";
  }
  if (key.addresses.length > 0 && !inside(key.addresses, call.address))
    return "address_not_allowed";
  if (key.version !== null && call.version !== undefined && call.version !== key.version) {
    return "version_not_allowed";
  }
  return null;
}

/**
 * Each address list read once. A cached introspection answer is the same object
 * for its whole window, so its list is built on the first request and reused by
 * the rest, and forgotten with the answer.
 */
const lists = new WeakMap<readonly string[], BlockList>();

/**
 * Whether an address is inside the list. An address that cannot be read is
 * outside, and so is everything when no entry can be read: an entry that is not
 * an address or a network allows nobody, never everybody.
 */
function inside(addresses: readonly string[], from: string | null | undefined): boolean {
  if (from === null || from === undefined) return false;
  const address = plain(from);
  const family = isIP(address);
  if (family === 0) return false;
  let list = lists.get(addresses);
  if (list === undefined) {
    list = blockListOf(addresses);
    lists.set(addresses, list);
  }
  return list.check(address, family === 4 ? "ipv4" : "ipv6");
}

/**
 * The address as a list compares it. A dual-stack socket reports an IPv4 client
 * as `::ffff:203.0.113.7`, which is read as the IPv4 address it carries rather
 * than trusted to the comparison; a link-local zone (`%eth0`) is dropped.
 */
function plain(from: string): string {
  const address = from.trim().split("%")[0] ?? "";
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/iu.exec(address);
  return mapped?.[1] ?? address;
}

function blockListOf(addresses: readonly string[]): BlockList {
  const list = new BlockList();
  for (const entry of addresses) {
    const [address = "", prefixText] = entry.trim().split("/");
    const family = isIP(address);
    if (family === 0) continue;
    const widest = family === 4 ? 32 : 128;
    const prefix = prefixText === undefined ? widest : Number(prefixText);
    if (!/^\d{1,3}$/u.test(prefixText ?? "0") || prefix > widest) continue;
    list.addSubnet(address, prefix, family === 4 ? "ipv4" : "ipv6");
  }
  return list;
}
