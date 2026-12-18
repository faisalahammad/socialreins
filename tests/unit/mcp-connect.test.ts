import { describe, expect, it } from "vitest";
import {
  claudeCodeCommand,
  connectPrompt,
  jsonConfig,
  mcpEndpoint,
  signInPrompt,
  tokenClaudeCodeCommand,
  tokenJsonConfig,
  tokenPrompt,
} from "@/lib/mcp-connect";

const url = mcpEndpoint("https://brain.example.com/");
const secret = "sr_team_live_abc";

describe("MCP connect snippets", () => {
  it("uses the plain OAuth address, with no token in it, without a double slash", () => {
    expect(url).toBe("https://brain.example.com/mcp");
    expect(mcpEndpoint("https://brain.example.com")).toBe(url);
    expect(url).not.toContain(secret);
  });
  it("makes the Claude Code command and a valid JSON config for the plain address", () => {
    expect(claudeCodeCommand(url)).toBe(`claude mcp add --transport http socialreins ${url}`);
    expect(JSON.parse(jsonConfig(url))).toEqual({ mcpServers: { socialreins: { type: "http", url } } });
  });
  it("tells the agent to use OAuth sign-in and never put a key in the address", () => {
    const p = connectPrompt(url);
    expect(p).toContain(url);
    expect(p).toMatch(/OAuth|sign in through my browser/);
    expect(p).not.toMatch(/sr_/);
    expect(p).toContain("list-social-sets");
  });
  it("puts a fallback token in the Authorization header and never in the address", () => {
    const cmd = tokenClaudeCodeCommand(url, secret);
    expect(cmd).toContain(`--header "Authorization: Bearer ${secret}"`);
    expect(cmd).not.toContain(`/mcp/${secret}`);
    expect(JSON.parse(tokenJsonConfig(url, secret))).toEqual({
      mcpServers: { socialreins: { type: "http", url, headers: { Authorization: `Bearer ${secret}` } } },
    });
    const p = tokenPrompt(url, secret);
    expect(p).toContain(url);
    expect(p).toContain(`Authorization: Bearer ${secret}`);
    expect(p).not.toContain(`/mcp/${secret}`);
  });
  it("gives the sign-in assistants the plain address, with no key", () => {
    expect(signInPrompt("https://brain.example.com/")).toContain("https://brain.example.com/mcp ");
    expect(signInPrompt("https://brain.example.com")).not.toContain("sr_");
  });
});
