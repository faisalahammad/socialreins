import { describe, expect, it } from "vitest";
import { AI_AGENTS_PATH, SOCIALREINS_MCP, aiAgent, aiAgents } from "@/lib/ai-agents";
import { hiddenOnSelfHost, marketingRoutes } from "@/lib/edition";
import { seoPage, seoPages } from "@/lib/seo";

// The menu labels in the order the screenshot shows, three columns row by row.
const menuOrder = [
  "ChatGPT",
  "OpenAI dots",
  "Claude",
  "Claude Duet",
  "Claude Cowork",
  "Claude Code",
  "Codex",
  "Cursor",
  "Gemini",
  "OpenClaw",
  "Hermes Agent",
  "Grok Bot",
  "Grok Build",
  "DeepSeek",
  "Kimi K3",
  "Muse",
  "Manus",
  "Cue",
  "Rakazo",
  "Perplexity Computer",
  "nanoclaw",
  "Paperclip",
  "MCP Server",
  "AI Agents CLI",
];

describe("the AI agents list", () => {
  it("has all 24 agents in the header menu order", () => {
    expect(aiAgents.map((a) => a.name)).toEqual(menuOrder);
  });

  it("gives every agent a unique slug, SEO entry, connection steps and prompt", () => {
    const slugs = aiAgents.map((a) => a.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const agent of aiAgents) {
      expect(aiAgent(agent.slug)).toEqual(agent);
      expect(agent.steps.length, agent.slug).toBeGreaterThanOrEqual(3);
      expect(agent.prompt.length, agent.slug).toBeGreaterThan(40);
      expect(agent.intro.length, agent.slug).toBeGreaterThan(60);
      expect(agent.status.length, agent.slug).toBeGreaterThan(30);
      const page = seoPage(`${AI_AGENTS_PATH}/${agent.slug}`);
      expect(page.title).toBe(agent.seoTitle);
      expect(page.description).toBe(agent.seoDescription);
    }
  });

  it("keeps the copy free of em dashes", () => {
    for (const agent of aiAgents) {
      const text = [agent.name, agent.headline, agent.intro, agent.short, agent.status, agent.about, agent.prompt, ...agent.steps.flatMap((s) => [s.title, s.body, s.code ?? ""])].join(" ");
      expect(text, agent.slug).not.toContain("\u2014");
    }
  });

  it("gives the hub and every agent a public page hidden on self-hosted installs", () => {
    expect(marketingRoutes).toContain(AI_AGENTS_PATH);
    expect(hiddenOnSelfHost(AI_AGENTS_PATH)).toBe(true);
    expect(hiddenOnSelfHost(`${AI_AGENTS_PATH}/cursor`)).toBe(true);
    expect(seoPages.map((p) => p.path)).toContain(AI_AGENTS_PATH);
    for (const agent of aiAgents) {
      expect(seoPages.map((p) => p.path)).toContain(`${AI_AGENTS_PATH}/${agent.slug}`);
    }
    expect(SOCIALREINS_MCP).toBe("https://brain.socialreins.com/mcp");
  });

  it("links every page to the MCP address and says when a directory listing is pending", () => {
    for (const agent of aiAgents) {
      const text = JSON.stringify(agent);
      expect(text, agent.slug).toContain("brain.socialreins.com/mcp");
    }
    expect(aiAgent("chatgpt")!.status).toContain("in OpenAI review");
    expect(aiAgent("claude")!.status).toContain("published in the Anthropic MCP directory");
    expect(aiAgent("grok-build")!.status).toContain("review is pending");
  });
});
