# SocialReins plugin for Claude Code

Connect Claude Code to SocialReins over MCP, on SocialReins Cloud or your own self-hosted server.

## Install

Add this repository as a marketplace and install the plugin:

```sh
claude plugin marketplace add socialreins/socialreins
claude plugin install socialreins@socialreins
```

When Claude Code enables the plugin it asks for the **SocialReins MCP address**:

- SocialReins Cloud: `https://brain.socialreins.com/mcp` (the default)
- Self-hosted: your `BRAIN_URL` followed by `/mcp`, for example `https://brain.example.com/mcp`
- Or a connection address with the key inside it (`https://your-host/mcp/<token>`) when your client cannot sign in through the browser

Claude Code then signs in through SocialReins in the browser, where you pick the team and whether the assistant can only read or can also write. Tokens can be revoked in the app under Developers > API tokens.

More setup for Claude, ChatGPT, Cursor and VS Code is at https://socialreins.com/docs/mcp.
