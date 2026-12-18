// MCP connection snippets. OAuth sign-in is the default: the plain MCP address has no key in it,
// and the client signs in through the browser. A token, for a client that cannot sign in, goes
// in the Authorization header only, never in the address.

/** The plain MCP address: no key or token in it. */
export const mcpEndpoint = (brain: string) => `${brain.replace(/\/$/, "")}/mcp`;

/** Claude Code's command for the OAuth address; run /mcp in Claude Code to sign in. */
export const claudeCodeCommand = (url: string) => `claude mcp add --transport http socialreins ${url}`;

/** The settings-file entry for Cursor, VS Code, Windsurf and other clients; the client starts sign-in. */
export const jsonConfig = (url: string) =>
  JSON.stringify({ mcpServers: { socialreins: { type: "http", url } } }, null, 2);

/** The prompt for an AI agent that adds the connector and has the person sign in through the browser. */
export const connectPrompt = (url: string) =>
  [
    "Connect yourself to my SocialReins MCP server.",
    `Name: socialreins. Transport: streamable HTTP. Address: ${url}`,
    "It signs in through my browser with OAuth. Add the connector, then open the sign-in it gives you so I can pick the team and allow access.",
    `In Claude Code run: ${claudeCodeCommand(url)}. Then run /mcp in Claude Code and choose Authenticate.`,
    "In Cursor, VS Code, Windsurf or another client, add it to the MCP settings file as a server named socialreins with type http and that address, then reload and start the sign-in.",
    "When it is connected, call list-social-sets and tell me what you see.",
  ].join("\n");

/** For a client that cannot sign in: a token in the Authorization header, never in the address. */
export const tokenClaudeCodeCommand = (url: string, secret: string) =>
  `${claudeCodeCommand(url)} \\\n  --header "Authorization: Bearer ${secret}"`;

/** The settings-file entry with a token in the Authorization header, and none in the address. */
export const tokenJsonConfig = (url: string, secret: string) =>
  JSON.stringify(
    { mcpServers: { socialreins: { type: "http", url, headers: { Authorization: `Bearer ${secret}` } } } },
    null,
    2,
  );

/** The prompt for an AI agent when the client can only use a token header. */
export const tokenPrompt = (url: string, secret: string) =>
  [
    "Connect yourself to my SocialReins MCP server.",
    `Name: socialreins. Transport: streamable HTTP. Address: ${url}`,
    "The address has no key. Send the token below as an Authorization: Bearer header; never put it in the address and never print it back to me.",
    `In Claude Code run: ${tokenClaudeCodeCommand(url, secret)}`,
    "In Cursor, VS Code, Windsurf or another client, add it to the MCP settings file as a server named socialreins with type http, that address and that headers entry, then reload.",
    "When it is connected, call list-social-sets and tell me what you see.",
  ].join("\n");

/** The short prompt for an assistant that signs in on its own: the plain address, no key. */
export const signInPrompt = (brain: string) =>
  `Add a custom MCP connector named SocialReins with the address ${mcpEndpoint(brain)} . It signs in through my browser: I will pick the team and allow it. Then call list-social-sets and tell me what you see.`;
