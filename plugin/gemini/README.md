# SocialReins extension for Gemini CLI

Install the extension from this repository:

```sh
gemini extensions install https://github.com/socialreins/socialreins
```

Gemini CLI connects to `https://brain.socialreins.com/mcp` and signs in through OAuth in the browser (it discovers the server metadata from the 401 response). No key is stored in the address. The extension adds context, `/socialreins:post`, `/socialreins:queue`, `/socialreins:approvals` and `/socialreins:analytics` commands, and the SocialReins MCP tools.

For a self-hosted server, override the server URL in `~/.gemini/settings.json` (local settings override the extension's server with the same name):

```json
{
  "mcpServers": {
    "socialreins": {
      "httpUrl": "https://your-brain-host/mcp"
    }
  }
}
```

More at https://socialreins.com/docs/plugins.
