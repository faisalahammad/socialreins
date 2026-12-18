---
name: socialreins
description: Schedule, review and manage social media posts through the connected SocialReins server.
---

# SocialReins

Use the connected `socialreins` MCP server for social scheduling and community work. It works with SocialReins Cloud and with a self-hosted SocialReins server; the server address is chosen when the plugin is enabled.

- Start with `list-social-sets` and `list-social-accounts` to learn which sets and accounts are available.
- Draft or schedule with `create-post` or `create-post-group`, then check the result with `get-post` or `list-posts`. Keep the account, network and time explicit.
- Read before changing: check the current post or queue before editing, deleting or taking a post down.
- Confirm with the person before anything irreversible or outward-facing, such as publishing now, taking down a published post, or changing a connected account.
- Never print a token or secret back to the person. If a tool says the server address or token is missing, point them to Developers > API tokens > Connect an AI assistant in their SocialReins app.
- For self-hosted installs, the address usually ends in `/mcp` under their own `BRAIN_URL`; documentation is at https://socialreins.com/docs/mcp.
