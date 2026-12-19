import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../..");
const readJson = (path: string) => JSON.parse(readFileSync(join(root, path), "utf8")) as Record<string, unknown>;
const hasEmDash = (s: string) => s.includes("\u2014");

describe("agent plugin packages", () => {
  it("keeps the OpenAI/ChatGPT portable plugin pointed at plain Cloud OAuth MCP with no token in the URL", () => {
    const manifest = readJson("plugins/agent/plugin.json");
    expect(manifest.name).toBe("socialreins");
    expect(manifest.$schema).toBe("https://agent-plugins.org/schemas/1.0.0/plugin.schema.json");
    const mcp = readJson("plugins/agent/mcp.json") as { mcpServers: { socialreins: { url: string; extensions: { "com.openai": { auth: Record<string, unknown> } } } } };
    const server = mcp.mcpServers.socialreins;
    expect(server.url).toBe("https://brain.socialreins.com/mcp");
    expect(server.url).not.toMatch(/sr_|token|key/i);
    expect(server.extensions["com.openai"].auth).toMatchObject({
      type: "oauth",
      authorizationUrl: "https://socialreins.com/oauth/authorize",
      tokenUrl: "https://brain.socialreins.com/oauth/token",
      registrationUrl: "https://brain.socialreins.com/oauth/register",
      client: { mode: "dcr" },
    });
    const iface = (manifest.extensions as { "com.openai": { interface: { shortDescription: string } } })["com.openai"].interface;
    expect(iface.shortDescription.length).toBeLessThanOrEqual(30);
    const review = (manifest.extensions as { "com.openai": { review: { test_cases: { positive: unknown[]; negative: unknown[] } } } })["com.openai"].review;
    expect(review.test_cases.positive).toHaveLength(5);
    expect(review.test_cases.negative).toHaveLength(3);
    expect(existsSync(join(root, "plugins/agent/skills/socialreins/SKILL.md"))).toBe(true);
    expect(existsSync(join(root, "plugins/agent/assets/logo.png"))).toBe(true);
    const marketplace = readJson(".agents/plugins/marketplace.json") as { plugins: { source: { path: string } }[] };
    expect(marketplace.plugins[0].source.path).toBe("./plugins/agent");
  });

  it("keeps the Grok Build root manifest and MCP config fixed to the public Cloud URL, with rules, skill and bot connector", () => {
    const rootManifest = readJson(".cursor-plugin/plugin.json") as { name: string; mcpServers: string; rules: string; skills: string; logo: string };
    expect(rootManifest.name).toBe("socialreins");
    expect(rootManifest.mcpServers).toBe("mcp.json");
    expect(rootManifest.rules).toBe("plugins/grok/rules");
    expect(rootManifest.skills).toBe("plugins/grok/skills");
    expect(rootManifest.logo).toBe("plugins/grok/assets/logo.png");
    const rootMcp = readJson("mcp.json") as { mcpServers: { socialreins: { url: string } } };
    expect(rootMcp.mcpServers.socialreins.url).toBe("https://brain.socialreins.com/mcp");
    const manifest = readJson("plugins/grok/.cursor-plugin/plugin.json") as { name: string; variables?: unknown };
    expect(manifest.name).toBe("socialreins");
    expect("variables" in manifest).toBe(false);
    const mcp = readJson("plugins/grok/mcp.json") as { mcpServers: { socialreins: { url: string } } };
    expect(mcp.mcpServers.socialreins.url).toBe("https://brain.socialreins.com/mcp");
    for (const file of ["plugins/grok/rules/socialreins.mdc", "plugins/grok/skills/socialreins/SKILL.md", "plugins/grok/bot/mcp-connections/socialreins.ts"]) expect(existsSync(join(root, file)), file).toBe(true);
    const connector = readFileSync(join(root, "plugins/grok/bot/mcp-connections/socialreins.ts"), "utf8");
    expect(connector).toContain("https://brain.socialreins.com/mcp");
    expect(connector).toContain("oauth: true");
    expect(connector).not.toMatch(/sr_|token=/);
  });

  it("keeps the Gemini CLI extension at the root with its context and namespaced commands", () => {
    const ext = readJson("gemini-extension.json") as { name: string; contextFileName: string; mcpServers: { socialreins: { httpUrl: string } } };
    expect(ext.name).toBe("socialreins");
    expect(ext.mcpServers.socialreins.httpUrl).toBe("https://brain.socialreins.com/mcp");
    expect(ext.mcpServers.socialreins.httpUrl).not.toMatch(/sr_|token|key/i);
    expect(existsSync(join(root, ext.contextFileName))).toBe(true);
    const commands = readdirSync(join(root, "commands/socialreins")).filter((f) => f.endsWith(".toml")).sort();
    expect(commands).toEqual(["analytics.toml", "approvals.toml", "post.toml", "queue.toml"]);
    for (const c of commands) expect(readFileSync(join(root, "commands/socialreins", c), "utf8")).toContain("description =");
  });

  it("keeps a fixed-address Claude directory package beside the configurable marketplace plugin", () => {
    const directory = readJson("plugins/claude-directory/.claude-plugin/plugin.json");
    expect(directory.name).toBe("socialreins");
    expect("userConfig" in directory).toBe(false);
    const mcp = readJson("plugins/claude-directory/.mcp.json") as { mcpServers: { socialreins: { type: string; url: string } } };
    expect(mcp.mcpServers.socialreins).toEqual({ type: "http", url: "https://brain.socialreins.com/mcp" });
    expect(existsSync(join(root, "plugins/claude-directory/.claude-plugin/icon.png"))).toBe(true);
    const configured = readJson("plugin/.mcp.json") as { mcpServers: { socialreins: { url: string } } };
    expect(configured.mcpServers.socialreins.url).toBe("https://brain.socialreins.com/mcp");
    const pluginManifest = readJson("plugin/.claude-plugin/plugin.json");
    expect("userConfig" in pluginManifest).toBe(false);
    expect(readdirSync(join(root, "plugins/claude-directory/commands")).filter((f) => f.endsWith(".md")).sort()).toEqual(["analytics.md", "approvals.md", "post.md", "queue.md"]);
  });

  it("keeps public MCP configs free of placeholder URLs", () => {
    for (const file of ["mcp.json", "plugin/.mcp.json", "plugins/grok/mcp.json", "plugins/claude-directory/.mcp.json", "plugins/agent/mcp.json"]) {
      const text = readFileSync(join(root, file), "utf8");
      expect(text, file).toContain("https://brain.socialreins.com/mcp");
      expect(text, file).not.toContain("${");
    }
  });

  it("keeps the Claude Code plugin commands and plain-address docs alongside its skill", () => {
    const commands = readdirSync(join(root, "plugin/commands")).filter((f) => f.endsWith(".md")).sort();
    expect(commands).toEqual(["analytics.md", "approvals.md", "post.md", "queue.md"]);
    for (const file of ["plugin/README.md", "plugins/agent/README.md", "plugins/grok/README.md", "plugin/gemini/README.md"]) {
      const text = readFileSync(join(root, file), "utf8");
      expect(hasEmDash(text), file).toBe(false);
    }
  });
});
