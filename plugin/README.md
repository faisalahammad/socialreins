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

No key goes in the address: Claude Code signs in through your browser when it connects.

Claude Code then signs in through SocialReins in the browser, where you pick the team and whether the assistant can only read or can also write. Tokens can be revoked in the app under Developers > API tokens.

## Commands and skill

The plugin adds a SocialReins skill and four commands:

- `/post`: draft, check with `validate_only` and schedule a post after confirmation.
- `/queue`: review or change a set's posting queue.
- `/approvals`: review and approve or reject posts waiting for approval.
- `/analytics`: summarize recent analytics for the networks that return numbers.

More setup for Claude, ChatGPT, Codex, Grok Build, Gemini CLI, Cursor and VS Code is at https://socialreins.com/docs/plugins and https://socialreins.com/docs/mcp.
