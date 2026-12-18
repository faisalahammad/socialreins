import { expect, test } from "@playwright/test";

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

test("a docs page has a Copy page menu for people and for AI agents", async ({ page }) => {
  await page.goto("/docs/self-hosted");
  const copy = page.getByRole("button", { name: "Copy page", exact: true });
  await copy.click();
  await expect(page.getByRole("status").filter({ hasText: "Page copied as Markdown." })).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain("# Install");
  expect(text).not.toContain("Copy page");

  await page.getByRole("button", { name: "More ways to share this page" }).click();
  const menu = page.getByRole("menu", { name: "Share this page" });
  // One flat list: no group headings.
  for (const heading of ["For people", "For AI agents", "For everyone"]) await expect(menu.getByText(heading)).toHaveCount(0);
  await expect(menu.getByRole("menuitem", { name: "View as Markdown" })).toHaveAttribute("href", "/docs/self-hosted.md");
  await expect(menu.getByRole("menuitem", { name: "Open in ChatGPT" })).toHaveAttribute("href", /^https:\/\/chatgpt\.com\/\?q=.*docs%2Fself-hosted\.md/);
  await expect(menu.getByRole("menuitem", { name: "Open in Claude" })).toHaveAttribute("href", /^https:\/\/claude\.ai\/new\?q=/);
  await expect(menu.getByRole("menuitem", { name: "Open in Gemini" })).toHaveAttribute("href", "https://gemini.google.com/app");
  // Each assistant shows its own mark beside its name.
  for (const name of ["Open in ChatGPT", "Open in Claude", "Open in Gemini"]) await expect(menu.getByRole("menuitem", { name }).locator("svg")).toHaveCount(1);
  await expect(menu.getByRole("menuitem", { name: "All pages for bots (llms.txt)" })).toHaveAttribute("href", "/llms.txt");

  await menu.getByRole("menuitem", { name: "Copy prompt for another agent" }).click();
  await expect(menu).toBeHidden();
  const prompt = await page.evaluate(() => navigator.clipboard.readText());
  expect(prompt).toContain("https://socialreins.com/docs/self-hosted.md");
  expect(prompt).toContain("Install and run SocialReins");

  // Escape closes it and gives the focus back to the button.
  await page.getByRole("button", { name: "More ways to share this page" }).click();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(page.getByRole("button", { name: "More ways to share this page" })).toBeFocused();
});

for (const path of ["/docs", "/docs/cloud/inbox", "/docs/api", "/docs/mcp", "/docs/plugins"]) {
  test(`${path} has the menu and names its Markdown twin in the head`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("button", { name: "Copy page", exact: true })).toBeVisible();
    const href = path === "/docs" ? "/docs.md" : `${path}.md`;
    await expect(page.locator('link[rel="alternate"][type="text/markdown"]')).toHaveAttribute("href", new RegExp(`^https://socialreins.com${href.replace(".", "\\.")}$`));
  });
}

test("the install and connect guides have a prompt to copy for an AI agent", async ({ page, request }) => {
  await page.goto("/docs/self-hosted");
  const box = page.getByRole("complementary", { name: "Let your AI agent install it" });
  await expect(box).toContainText("https://socialreins.com/docs/self-hosted.md");
  // An icon alone, no words on the button; the assistants open from their own marks beside it.
  await expect(box.getByRole("button", { name: "Copy prompt" })).toHaveText("");
  await expect(box.getByRole("link", { name: "Open in Claude" })).toHaveAttribute("href", /^https:\/\/claude\.ai\/new\?q=/);
  await expect(box.getByRole("link", { name: "Open in ChatGPT" })).toHaveAttribute("href", /^https:\/\/chatgpt\.com\/\?q=/);
  await expect(box.getByRole("link", { name: "Open in Gemini" })).toBeVisible();
  await box.getByRole("button", { name: "Copy prompt" }).click();
  await expect(box.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe((await box.locator("p.select-all").innerText()).trim());

  await page.goto("/docs/mcp");
  await expect(page.getByRole("complementary", { name: "Let your AI agent connect itself" })).toContainText("docs/mcp.md");
  await expect(page.getByRole("heading", { name: "Connect an AI assistant" })).toBeVisible();

  // The Markdown twin does not tell an agent to copy a prompt.
  const md = await (await request.get("/docs/self-hosted.md")).text();
  expect(md).not.toContain("Let your AI agent install it");
});
