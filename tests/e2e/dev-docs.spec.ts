import { expect, test } from "@playwright/test";

test("the API page explains tokens, checking a post and retries, and links the openapi file", async ({ page }) => {
  await page.goto("/docs/api");
  await expect(page.getByRole("heading", { level: 1, name: "The SocialReins REST API" })).toBeVisible();
  for (const h of ["Authentication", "Create a post", "Check before you post", "Retry safely", "Errors and limits", "Endpoint reference"]) {
    await expect(page.getByRole("heading", { level: 2, name: h })).toBeVisible();
  }
  await expect(page.getByText("sr_team_live_")).toBeVisible();
  await expect(page.getByRole("link", { name: "openapi.json" }).first()).toHaveAttribute("href", "https://brain.socialreins.com/openapi.json");
  await expect(page.getByRole("link", { name: "MCP server" }).first()).toBeVisible();
});

test("the MCP page gives the address, both ways to connect and the tools", async ({ page }) => {
  await page.goto("/docs/mcp");
  await expect(page.getByRole("heading", { level: 1, name: "Use SocialReins from an AI assistant" })).toBeVisible();
  await expect(page.getByText("https://brain.socialreins.com/mcp").first()).toBeVisible();
  await expect(page.getByText("claude mcp add --transport http socialreins")).toBeVisible();
  for (const tool of ["create-post", "get-post-group", "retry-post", "get-analytics", "takedown-post-group", "set-queue"]) {
    await expect(page.getByText(tool, { exact: true }).first()).toBeVisible();
  }
  await expect(page.getByRole("link", { name: "REST API" }).first()).toHaveAttribute("href", "/docs/api");
});

test("the docs index and the AI guide point to both developer pages", async ({ page }) => {
  await page.goto("/docs");
  await expect(page.getByRole("heading", { level: 2, name: "For developers" })).toBeVisible();
  await page.getByRole("link", { name: "MCP server" }).click();
  await expect(page).toHaveURL(/\/docs\/mcp$/);
  await page.goto("/docs/cloud/ai");
  await expect(page.getByRole("link", { name: "MCP server page" })).toHaveAttribute("href", "/docs/mcp");
});

test("the plugins page lists each assistant and its package", async ({ page }) => {
  await page.goto("/docs/plugins");
  await expect(page.getByRole("heading", { level: 1, name: "Plugins for AI agents" })).toBeVisible();
  for (const heading of ["Claude Code", "ChatGPT and Codex (OpenAI)", "Grok Build and Grok bots", "Gemini CLI", "Self-hosted servers"]) {
    await expect(page.getByRole("heading", { level: 2, name: heading })).toBeVisible();
  }
  await expect(page.getByText("claude plugin marketplace add socialreins/socialreins").first()).toBeVisible();
  await expect(page.getByText("codex plugin marketplace add socialreins/socialreins").first()).toBeVisible();
  await expect(page.getByText("gemini extensions install https://github.com/socialreins/socialreins").first()).toBeVisible();
  await page.goto("/docs");
  await expect(page.getByRole("link", { name: "Plugins for AI agents" })).toHaveAttribute("href", "/docs/plugins");
});
