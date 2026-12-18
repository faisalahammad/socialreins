# SocialReins plugin and bot connector for Grok Build

A Grok Build plugin (`.cursor-plugin/plugin.json`) that bundles:

- `mcp.json`: the SocialReins MCP server at `${SOCIALREINS_MCP_URL}` (defaults to SocialReins Cloud `https://brain.socialreins.com/mcp`; set the variable to a self-hosted `BRAIN_URL/mcp`).
- `rules/socialreins.mdc`: always-on guidance to use SocialReins for posting and review.
- `skills/socialreins/SKILL.md`: workflows for posting, checking, queues, approvals and analytics.
- `bot/mcp-connections/socialreins.ts`: example Agent SDK bot connector using OAuth.

## Install in Grok Build

Copy this folder to `~/.cursor/plugins/local/socialreins`, restart Grok Build (or run **Developer: Reload Window**), open **Customize**, and confirm the SocialReins plugin appears. Add it from a team marketplace or publish through https://cursor.com/marketplace/publish when ready. This repository's package is prepared but not yet submitted to the Grok Build Marketplace.

## MCP connector only

Grok Build also discovers OAuth on a remote MCP server directly. Put this in your `mcp.json`:

```json
{
  "mcpServers": {
    "socialreins": {
      "url": "https://brain.socialreins.com/mcp"
    }
  }
}
```

## Grok API bots

For a Grok API request that uses Remote MCP tools, add the server in the request's `tools` array:

```json
{
  "type": "mcp",
  "server_url": "https://brain.socialreins.com/mcp",
  "server_label": "socialreins"
}
```

A token, when the API client needs one, goes only in the `authorization` header (never in the URL): `"authorization": "Bearer $SOCIALREINS_TOKEN"`.

More at https://socialreins.com/docs/plugins.
