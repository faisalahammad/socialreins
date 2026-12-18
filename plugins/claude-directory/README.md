# SocialReins for Claude Code

Connect Claude Code to SocialReins Cloud over MCP. The server signs in through your browser, so no key belongs in the server address.

The package adds one skill and four slash commands:

- `/post`: draft a post, check it with `validate_only` and schedule it after you confirm.
- `/queue`: review or change a posting queue.
- `/approvals`: review posts waiting for approval and approve or reject the ones you choose.
- `/analytics`: summarize recent analytics for the networks that return numbers.

People who run their own SocialReins server can use the configurable package in the repository's plugin folder with their own server address. Documentation lives at https://socialreins.com/docs/plugins and https://socialreins.com/docs/mcp.
