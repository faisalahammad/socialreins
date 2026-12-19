# SocialReins Agent Plugin (ChatGPT, Codex, Grok Build)

A portable [Agent Plugin](https://agent-plugins.org) with the SocialReins MCP connection, a skill and listing metadata for OpenAI ChatGPT and Codex. For Grok Build, which supports the Agent Plugin standard, this folder is a portable package; use `plugins/grok/` for Grok Build-specific rules and a configurable server URL.

- `plugin.json`: portable manifest plus `extensions.com.openai` listing metadata.
- `mcp.json`: the streamable HTTP server at `https://brain.socialreins.com/mcp` with OAuth via dynamic client registration (no key in the URL).
- `skills/socialreins/SKILL.md`: workflows for posting, checking, queues, approvals and analytics.

## Try it locally

Codex CLI can add this repository as a local marketplace (the root `.agents/plugins/marketplace.json` points at this folder):

```sh
codex plugin marketplace add socialreins/socialreins
```

In ChatGPT, add a custom MCP connector at `https://brain.socialreins.com/mcp` to test without the package, or use the plugin's upload ZIP in the OpenAI Plugins dashboard.

## Package for OpenAI submission

From this folder, zip the contents with the manifest at the ZIP root:

```sh
zip -r ../../socialreins-agent-plugin.zip plugin.json mcp.json skills agents assets README.md
```

The package is prepared but **not yet submitted**: the OpenAI directory needs the maintainers' OpenAI organization with Apps Management write access, identity verification, the domain verification token served at `https://brain.socialreins.com/.well-known/openai-apps-challenge`, plus reviewer test login details, five positive and three negative test cases and a demo recording. No fake review metadata or secrets are in this folder.

For a self-hosted server, use the plain `https://<your-brain-host>/mcp` address as a custom MCP connector in ChatGPT/Codex or copy this folder and replace the URL in `mcp.json` for a local plugin. The public OpenAI directory submission uses SocialReins Cloud.

More at https://socialreins.com/docs/plugins.
