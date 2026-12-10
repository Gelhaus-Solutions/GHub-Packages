/**
 * A key's limits, which are only ever applied here.
 *
 * Identity hands a key's addresses, surfaces and version pin to the application
 * because its cached answer cannot know where one request came from. So nothing
 * upstream catches a mistake in this file: a key limited to one office's network
 * that this lets through is a key that works from anywhere, and nobody finds out
 * until it leaks. Every limit is tested both ways, and the order is pinned,
 * because a refusal has to read the same here as in Integrate.
 */

import { describe, expect, it } from "vitest";
import { keyRefusal, type KeyCall } from "./key";
import type { Introspection, ServiceAccountFact } from "./types";

type Key = NonNullable<ServiceAccountFact["key"]>;

function aMachine(key: Partial<Key> | null = {}): Introspection {
  return {
    active: true,
    principal: "service_account",
    subject: "sa_fristen_sync",
    serviceAccount: {
      id: "sa_fristen_sync",
      name: "Fristen-Sync",
      orgId: "org_kanzlei_sommer",
      orgSlug: "kanzlei-sommer",
      enterpriseId: null,
      appRole: "automation",
      ...(key === null
        ? {}
        : {
            key: {
              id: "key_1",
              permissions: ["legal:documents.read", "legal:documents.write"],
              addresses: [],
              surfaces: ["rest", "graphql"],
              version: null,
              ...key,
            },
          }),
    },
    revalidateWithin: 60,
  };
}

const call = (overrides: Partial<KeyCall> = {}): KeyCall => ({
  address: "203.0.113.7",
  surface: "rest",
  ...overrides,
});

describe("what there is to apply", () => {
  it("applies nothing to a person", () => {
    const person: Introspection = {
      active: true,
      subject: "a-pairwise-subject",
      revalidateWithin: 60,
    };

    expect(keyRefusal(person, call({ surface: "mcp", address: null }))).toBeNull();
  });

  it("applies nothing to a service account's token made without a key", () => {
    expect(keyRefusal(aMachine(null), call({ surface: "mcp", address: null }))).toBeNull();
  });

  it("lets a key make a call inside every limit", () => {
    const answer = aMachine({ addresses: ["203.0.113.0/24"], version: "2026-10-01" });

    expect(
      keyRefusal(answer, call({ permission: "legal:documents.read", version: "2026-10-01" })),
    ).toBeNull();
  });
});

describe("the way it calls", () => {
  it("refuses a surface the key does not list", () => {
    expect(keyRefusal(aMachine(), call({ surface: "mcp" }))).toBe("surface_not_allowed");
  });

  it("refuses every surface when the key lists none", () => {
    expect(keyRefusal(aMachine({ surfaces: [] }), call())).toBe("surface_not_allowed");
  });
});

describe("the permission", () => {
  it("refuses one the key does not hold", () => {
    expect(keyRefusal(aMachine(), call({ permission: "legal:documents.delete" }))).toBe(
      "permission_not_allowed",
    );
  });

  it("asks nothing of an operation that needs no permission", () => {
    expect(keyRefusal(aMachine({ permissions: [] }), call())).toBeNull();
  });

  it("refuses every permission when the key holds none", () => {
    expect(
      keyRefusal(aMachine({ permissions: [] }), call({ permission: "legal:documents.read" })),
    ).toBe("permission_not_allowed");
  });
});

describe("the address", () => {
  it("allows anywhere when the key names no address, even a request with none", () => {
    expect(keyRefusal(aMachine(), call({ address: undefined }))).toBeNull();
  });

  it("allows an address inside a network and refuses one outside it", () => {
    const answer = aMachine({ addresses: ["10.20.0.0/16"] });

    expect(keyRefusal(answer, call({ address: "10.20.255.1" }))).toBeNull();
    expect(keyRefusal(answer, call({ address: "10.21.0.1" }))).toBe("address_not_allowed");
  });

  it("reads a bare address as that one host", () => {
    const answer = aMachine({ addresses: ["198.51.100.10"] });

    expect(keyRefusal(answer, call({ address: "198.51.100.10" }))).toBeNull();
    expect(keyRefusal(answer, call({ address: "198.51.100.11" }))).toBe("address_not_allowed");
  });

  it("matches IPv6 networks", () => {
    const answer = aMachine({ addresses: ["2001:db8:42::/48"] });

    expect(keyRefusal(answer, call({ address: "2001:db8:42:7::1" }))).toBeNull();
    expect(keyRefusal(answer, call({ address: "2001:db8:43::1" }))).toBe("address_not_allowed");
  });

  it("reads an IPv4 client on a dual-stack socket as the IPv4 address it is", () => {
    const answer = aMachine({ addresses: ["10.20.0.0/16"] });

    expect(keyRefusal(answer, call({ address: "::ffff:10.20.3.4" }))).toBeNull();
    expect(keyRefusal(answer, call({ address: "::FFFF:10.21.3.4" }))).toBe("address_not_allowed");
  });

  it("refuses a request with no address, or one that is not an address, when the key is limited", () => {
    const answer = aMachine({ addresses: ["10.20.0.0/16"] });

    expect(keyRefusal(answer, call({ address: undefined }))).toBe("address_not_allowed");
    expect(keyRefusal(answer, call({ address: null }))).toBe("address_not_allowed");
    expect(keyRefusal(answer, call({ address: "localhost" }))).toBe("address_not_allowed");
  });

  it("lets an entry it cannot read allow nobody, never everybody", () => {
    expect(
      keyRefusal(aMachine({ addresses: ["10.0.0.300/8"] }), call({ address: "10.0.0.1" })),
    ).toBe("address_not_allowed");
    expect(
      keyRefusal(aMachine({ addresses: ["10.0.0.0/33"] }), call({ address: "10.0.0.1" })),
    ).toBe("address_not_allowed");
    expect(
      keyRefusal(
        aMachine({ addresses: ["not a network", "10.0.0.0/8"] }),
        call({ address: "10.0.0.1" }),
      ),
    ).toBeNull();
  });

  it("gives the same answer to the same cached answer, request after request", () => {
    const answer = aMachine({ addresses: ["10.20.0.0/16"] });

    expect(keyRefusal(answer, call({ address: "10.20.0.1" }))).toBeNull();
    expect(keyRefusal(answer, call({ address: "10.99.0.1" }))).toBe("address_not_allowed");
    expect(keyRefusal(answer, call({ address: "10.20.0.2" }))).toBeNull();
  });
});

describe("the version", () => {
  it("refuses a version other than the one the key is pinned to", () => {
    expect(keyRefusal(aMachine({ version: "2026-10-01" }), call({ version: "2026-07-01" }))).toBe(
      "version_not_allowed",
    );
  });

  it("does not refuse a request that names no version", () => {
    expect(keyRefusal(aMachine({ version: "2026-10-01" }), call())).toBeNull();
  });

  it("lets a key with no pin call any version", () => {
    expect(keyRefusal(aMachine(), call({ version: "2026-07-01" }))).toBeNull();
  });
});

describe("the order, which is the gateway's", () => {
  it("names the way it calls, then the permission, then the address, then the version", () => {
    const answer = aMachine({ addresses: ["10.20.0.0/16"], version: "2026-10-01" });
    const everything = call({
      surface: "mcp",
      permission: "legal:documents.delete",
      address: "192.0.2.1",
      version: "2026-07-01",
    });

    expect(keyRefusal(answer, everything)).toBe("surface_not_allowed");
    expect(keyRefusal(answer, { ...everything, surface: "rest" })).toBe("permission_not_allowed");
    expect(
      keyRefusal(answer, { ...everything, surface: "rest", permission: "legal:documents.read" }),
    ).toBe("address_not_allowed");
    expect(
      keyRefusal(answer, {
        ...everything,
        surface: "rest",
        permission: "legal:documents.read",
        address: "10.20.0.1",
      }),
    ).toBe("version_not_allowed");
  });
});
