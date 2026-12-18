# SocialReins for Claude Code

Connect Claude Code to SocialReins Cloud over MCP. It signs in through your browser; no key goes in the address.

This folder is the fixed-address package for the Claude plugin directory. It adds a skill and four commands:

- `/post`: draft, check with `validate_only` and schedule a post after confirmation.
- `/queue`: review or change a set's posting queue.
- `/approvals`: review and approve or reject posts waiting for approval.
- `/analytics`: summarize recent analytics for the networks that return numbers.

For a self-hosted server, use the configurable plugin in the repository's `plugin/` folder or add your own `BRAIN_URL/mcp` with `claude mcp add --transport http socialreins https://<your-brain-host>/mcp`.

More at https://socialreins.com/docs/plugins and https://socialreins.com/docs/mcp.
