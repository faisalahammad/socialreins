// Grok Build Agent SDK bot connector for SocialReins.
// Copy this file to bot/mcp-connections/socialreins.ts in a Grok Build agent.
// For a self-hosted install, replace the URL with https://<your-brain-host>/mcp.
import { defineConnection } from "@grok/agent-sdk/connections";

export default defineConnection({
  url: "https://brain.socialreins.com/mcp",
  oauth: true,
  advertiseTools: true,
  optional: true,
});
