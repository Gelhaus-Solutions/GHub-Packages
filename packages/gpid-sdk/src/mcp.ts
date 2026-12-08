/**
 * The resource server's half of the MCP door.
 *
 * An MCP host finds where to get a token by asking the product, not this
 * service: it fetches the product's protected resource metadata (RFC 9728),
 * reads the authorization server from it, and only then comes here. So the
 * document has to be served by every product that runs an MCP server, at its
 * own origin, and this is the one copy of what it says.
 *
 * A token this service cuts for an MCP host carries the product's MCP address
 * as its audience (RFC 8707). A product checks the signature against the
 * service's published keys, the issuer, the expiry, and that `aud` is its own
 * address exactly, and refuses anything else: a token a host holds for another
 * product is not a token for this one.
 */

/** Where RFC 9728 puts the document, at the product's own origin. */
export const PROTECTED_RESOURCE_PATH = "/.well-known/oauth-protected-resource";

/** RFC 9728's document, as a product serves it. */
export interface ProtectedResourceMetadata {
  resource: string;
  authorization_servers: string[];
  scopes_supported: string[];
  bearer_methods_supported: ["header"];
  resource_name?: string;
}

/**
 * The document a product serves at {@link PROTECTED_RESOURCE_PATH}.
 *
 * `resource` is the exact address staff recorded as the product's MCP server,
 * and `issuer` this service's issuer. `scopes` are the keys the product
 * publishes with `publishPermissions`, so a host can ask for them by name.
 */
export function protectedResourceMetadata(input: {
  resource: string;
  issuer: string;
  scopes: readonly string[];
  name?: string;
}): ProtectedResourceMetadata {
  return {
    resource: input.resource,
    authorization_servers: [input.issuer.replace(/\/+$/u, "")],
    scopes_supported: [...input.scopes],
    bearer_methods_supported: ["header"],
    ...(input.name === undefined ? {} : { resource_name: input.name }),
  };
}

/**
 * The `WWW-Authenticate` value a product answers an unauthenticated MCP request
 * with, which is how a host learns where the metadata is (RFC 9728 section 5.1).
 */
export function mcpChallenge(resourceOrigin: string): string {
  const metadata = `${resourceOrigin.replace(/\/+$/u, "")}${PROTECTED_RESOURCE_PATH}`;
  return `Bearer resource_metadata="${metadata}"`;
}
