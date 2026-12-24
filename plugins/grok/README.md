# SocialReins plugin and bot connector for Grok Build

A Grok Build plugin (`.cursor-plugin/plugin.json` at the repository root, with a standalone package here) that bundles:

- `mcp.json`: the SocialReins MCP server at `https://brain.socialreins.com/mcp`. For a self-hosted server, edit this URL to your `BRAIN_URL/mcp`.
- `rules/socialreins.mdc`: always-on guidance to use SocialReins for posting and review.
- `skills/socialreins/SKILL.md`: workflows for posting, checking, queues, approvals and analytics.
- `bot/mcp-connections/socialreins.ts`: example Agent SDK bot connector using OAuth.

## Install in Grok Build

For the published plugin, use the repository root manifest `.cursor-plugin/plugin.json`, which points at the rules, skill, logo and fixed `mcp.json` here. For a local copy, copy this folder to `~/.cursor/plugins/local/socialreins`, restart Grok Build (or run **Developer: Reload Window**), open **Customize**, and confirm the SocialReins plugin appears. In the terminal, copy it to `~/.grok/plugins/socialreins` instead. Marketplace submission is at https://cursor.com/marketplace/publish.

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
