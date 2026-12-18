import { SITE_URL } from "@/lib/seo";

// The sentence a person hands to their AI agent for one docs page: it names the page's Markdown address, which the agent
// reads, and says what to do with it. The install guide asks the agent to do the whole install; every other page asks it
// to answer from the page and to say so when the page does not cover something.
const tasks: Record<string, string> = {
  "/docs/self-hosted":
    "Install and run SocialReins on this machine by following that page step by step. Ask me before you do anything that costs money, opens a port to the internet or needs a secret, and never print a secret back to me. Tell me the address to open when it is running.",
  "/docs/cloud": "Walk me through getting started with SocialReins Cloud, one step at a time.",
  "/docs/self-hosted/apps": "Help me create the network apps and keys SocialReins needs, one network at a time, and tell me exactly what to click and paste.",
  "/docs/cloud/apps": "Help me create the network apps and keys SocialReins needs, one network at a time, and tell me exactly what to click and paste.",
  "/docs/self-hosted/ai": "Help me set up the AI features for my SocialReins install and check that they work.",
  "/docs/mcp": "Connect the SocialReins MCP server on that page to the AI client I am using now. Use the plain MCP address and sign in through my browser; never put a token in the address. If the client cannot sign in, ask me for an API token to send only as an Authorization: Bearer header and never print it back. Then check that it works.",
  "/docs/plugins": "Set up the SocialReins plugin or connector for the AI client or bot platform I am using, following that page. Use browser sign-in with the plain MCP address and never put a token in the URL. Then check that it works.",
  "/docs/api": "Use that page to call the SocialReins API for me. Ask me for an API token when you need one and never print it back.",
};

export function agentPrompt(path: string): string {
  const url = `${SITE_URL}${path === "/docs" ? "/docs.md" : `${path}.md`}`;
  const task = tasks[path] ?? "Read it, then answer my questions about SocialReins from it. If the page does not cover something, say so instead of guessing.";
  return `Read ${url} (SocialReins docs, in Markdown). ${task}`;
}
