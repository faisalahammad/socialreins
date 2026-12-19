import { createServer, type Server } from "node:http";
import { expect, test, type Page } from "@playwright/test";

// The public wall at /wall/<team>, read in the browser from brain's public route: no sign-in. The
// page itself answers a team that is none with a 404, so it asks brain from the server as well;
// page.route cannot answer that, so this stands in for brain's public route on the server's port.
const wallAnswer = { team: "Acme Co.", items: [] };
let standIn: Server | null = null;

// The stand-in server holds port 8080: keep this file's tests in one worker, in order.
test.describe.configure({ mode: "default" });

test.beforeAll(async () => {
  standIn = createServer((req, res) => {
    const team = decodeURIComponent((req.url ?? "").split("/").pop() ?? "");
    const found = team === "acme";
    res.writeHead(found ? 200 : 404, { "content-type": "application/json" });
    res.end(JSON.stringify(found ? wallAnswer : { error: "not_found" }));
  });
  // The slug-redirect spec binds the same port for its own server, so wait for it to be free.
  for (let tries = 0; ; tries++) {
    const taken = await new Promise<Error | null>((done) => {
      const failed = (e: Error) => {
        standIn!.off("listening", ok);
        done(e);
      };
      const ok = () => {
        standIn!.off("error", failed);
        done(null);
      };
      standIn!.once("error", failed);
      standIn!.once("listening", ok);
      standIn!.listen(8080);
    });
    if (!taken) break;
    if (tries > 120) throw new Error(`no stand-in for brain on 8080: ${taken.message}`);
    await new Promise((done) => setTimeout(done, 250));
  }
});
test.afterAll(async () => {
  if (standIn?.listening) await new Promise((done) => standIn!.close(done));
});

const wall = {
  team: "Acme Co.",
  items: [
    { text: "Best shop I know", author_name: "Fan Test", author_handle: "fan.test", platform: "bluesky", published_at: "2026-11-29T09:00:00Z" },
    { text: "They answered in minutes", author_name: null, author_handle: "quick.fan", platform: "x", published_at: "2026-11-28T09:00:00Z" },
  ],
};

async function brain(page: Page, answer: { status: number; json: unknown }, asked: string[] = []) {
  await page.route("**/v1/public/testimonials/*", (route) => {
    asked.push(route.request().url());
    return route.fulfill(answer);
  });
  return asked;
}

test("a team's wall shows the quotes it published, with each author and network", async ({ page }) => {
  const asked = await brain(page, { status: 200, json: wall });
  await page.goto("/wall/acme");
  await expect(page.getByRole("heading", { name: "Acme Co.", level: 1 })).toBeVisible();
  expect(asked[0]).toMatch(/\/v1\/public\/testimonials\/acme$/);
  await expect(page.getByText("2 quotes. Each is shown with its author's name and network because they agreed to it.")).toBeVisible();
  const quotes = page.locator('ul[aria-label="What people say about Acme Co."] > li');
  await expect(quotes).toHaveCount(2);
  await expect(quotes.first()).toContainText("Best shop I know");
  await expect(quotes.first()).toContainText("Fan Test (@fan.test) on Bluesky");
  await expect(quotes.first().locator("time")).toHaveAttribute("datetime", "2026-11-29T09:00:00Z");
  // A quote whose author has no name still says who it was.
  await expect(quotes.nth(1)).toContainText("@quick.fan on X");
  // Nothing of the team's own data is drawn: no link back to the original, no note.
  await expect(page.getByRole("link", { name: /View on|the original/ })).toHaveCount(0);
  // No Review or AggregateRating structured data, in anything on the page.
  const structured = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(structured.some((s) => /"Review"|AggregateRating/.test(s))).toBe(false);
  await expect(page.getByRole("link", { name: /Made with SocialReins/ })).toHaveAttribute("href", "/");
});

test("a visitor reports a wall with a reason and an optional email", async ({ page }) => {
  const asked = await brain(page, { status: 200, json: wall });
  await page.route("**/auth/providers", (route) => route.fulfill({ json: { google: false, turnstile_site_key: null } }));
  const sent: unknown[] = [];
  await page.route("**/v1/public/testimonials/acme/report", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ status: 202, json: {} });
  });
  await page.goto("/wall/acme");
  await expect(page.getByRole("heading", { name: "Acme Co.", level: 1 })).toBeVisible();
  expect(asked[0]).toMatch(/\/v1\/public\/testimonials\/acme$/);
  await page.getByText("Report this wall").click();
  await page.getByLabel("What is wrong with it?").selectOption("spam");
  await page.getByLabel("Email for an answer (optional)").fill("me@example.com");
  await page.getByRole("button", { name: "Send the report" }).click();
  await expect(page.getByText("Thank you. We read every report.")).toBeVisible();
  expect(sent).toEqual([{ reason: "spam", email: "me@example.com" }]);
});

test("a wall with nothing on it says so, and an address that is no team's says that instead", async ({ page }) => {
  await brain(page, { status: 200, json: { team: "Acme Co.", items: [] } });
  await page.goto("/wall/acme");
  await expect(page.getByText("Nothing is on this wall yet.")).toBeVisible();
  await expect(page.getByText("The team has not put any testimonial on its wall.")).toBeVisible();
  await expect(page.locator('ul[aria-label^="What people say about"]')).toHaveCount(0);

  await brain(page, { status: 404, json: { error: "not_found" } });
  const missing = await page.goto("/wall/not-a-team");
  // A team that is none, or a wall an admin took down, is a real 404 rather than a 200 that says so.
  expect(missing?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "No wall at this address", level: 1 })).toBeVisible();
  await expect(page.getByText("Either the address is not a team's, or the team does not have a wall.")).toBeVisible();

  // brain down: honest, and Retry reads it again.
  await page.route("**/v1/public/testimonials/*", (route) => route.fulfill({ status: 500, json: { error: "internal_error" } }));
  await page.goto("/wall/acme");
  await expect(page.getByRole("alert").filter({ hasText: "The wall couldn't be loaded." })).toBeVisible();
  await brain(page, { status: 200, json: wall });
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("heading", { name: "Acme Co.", level: 1 })).toBeVisible();
});
