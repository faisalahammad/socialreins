import { expect, test, type Page } from "@playwright/test";

const user = { id: "u1", email: "me@example.com", name: "Mira", username: null, current_team: { id: "t1", name: "Acme", code: "acme22", role: "owner" } };
async function brain(page: Page) {
  await page.route("**/auth/me", (route) => route.fulfill({ json: user }));
  await page.route("**/auth/passkeys", (route) => route.fulfill({ json: [{ id: "k1", name: "Laptop", created_at: "2026-10-01T10:00:00Z" }] }));
  await page.route("**/v1/teams", (route) => route.fulfill({ json: [user.current_team] }));
  await page.route(/\/v1\/(?!teams)[^?]*(\?.*)?$/, (route) => route.fulfill({ json: [] }));
}
const help = (page: Page) => page.getByRole("dialog", { name: "Keyboard shortcuts" });
const button = (page: Page) => page.getByRole("banner").getByRole("button", { name: "Keyboard shortcuts" });

// A key does nothing before the app has mounted and started to listen, so it is pressed again until it has an effect.
const until = (page: Page, keys: string[], done: () => Promise<void>) =>
  expect(async () => {
    for (const k of keys) await page.keyboard.press(k);
    await done();
  }).toPass();

test("the keyboard button and the ? key open one help on every page, with the keys that work everywhere", async ({ page }) => {
  await brain(page);
  await page.goto("/t/acme22/home");
  await expect(button(page)).toBeVisible();
  await button(page).click();
  await expect(help(page).getByRole("heading", { name: "Go to" })).toBeVisible();
  await expect(help(page).getByRole("heading", { name: "Everywhere" })).toBeVisible();
  await expect(help(page).getByText("G then P")).toBeVisible();
  // The keys are keycaps, and the dialog itself holds the focus, not its Close button.
  await expect(help(page).locator("kbd").first()).toBeVisible();
  await expect(help(page)).toBeFocused();
  // A click on the veil closes it.
  await page.mouse.click(5, 5);
  await expect(help(page)).toHaveCount(0);
  await button(page).click();
  await page.keyboard.press("Escape");
  await expect(help(page)).toHaveCount(0);
  await expect(button(page)).toBeFocused();
  await until(page, ["?"], () => expect(help(page)).toBeVisible({ timeout: 1000 }));
  await page.keyboard.press("Escape");
  await expect(help(page)).toHaveCount(0);
});

test("the account menu offers Keyboard shortcuts, with the ? hint, and opens the same help", async ({ page }) => {
  await brain(page);
  await page.goto("/t/acme22/home");
  await page.locator("aside button[data-account]:visible").click();
  const menu = page.locator(".account-menu");
  const key = menu.getByRole("button", { name: "Keyboard shortcuts", exact: true });
  await expect(key).toBeVisible();
  await expect(key.locator("kbd")).toHaveText("?");
  await key.click();
  await expect(menu).toBeHidden();
  await expect(help(page).getByRole("heading", { name: "Everywhere" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(help(page)).toHaveCount(0);
});

test("G then a letter goes to a page and N writes a new post, never while typing", async ({ page }) => {
  await brain(page);
  await page.goto("/t/acme22/home");
  await expect(button(page)).toBeVisible();
  await until(page, ["g", "c"], () => expect(page).toHaveURL(/\/comments$/, { timeout: 1000 }));
  await until(page, ["g", "d"], () => expect(page).toHaveURL(/\/calendar$/, { timeout: 1000 }));
  await until(page, ["g", "h"], () => expect(page).toHaveURL(/\/home$/, { timeout: 1000 }));
  await until(page, ["n"], () => expect(page).toHaveURL(/\/posts\/new$/, { timeout: 1000 }));
  // A G that is not followed by a page letter in time, or by anything else, does nothing.
  await page.goto("/t/acme22/home");
  await expect(button(page)).toBeVisible();
  await page.keyboard.press("g");
  await page.keyboard.press("Escape");
  await page.keyboard.press("p");
  await expect(page).toHaveURL(/\/home$/);
  // In a box the letters are letters.
  await page.evaluate(() => {
    const box = document.createElement("input");
    box.id = "scratch";
    document.body.append(box);
    box.focus();
  });
  await page.keyboard.type("gp?n");
  await expect(page.locator("#scratch")).toHaveValue("gp?n");
  await expect(page).toHaveURL(/\/home$/);
  await expect(help(page)).toHaveCount(0);
});

test("Escape in a box gives the keyboard back, so G then a letter works again", async ({ page }) => {
  await brain(page);
  await page.goto("/t/acme22/home");
  await expect(button(page)).toBeVisible();
  await page.evaluate(() => {
    const box = document.createElement("input");
    box.id = "scratch";
    document.body.append(box);
    box.focus();
  });
  await page.keyboard.type("g");
  await expect(page.locator("#scratch")).toHaveValue("g");
  await page.keyboard.press("Escape");
  await expect(page.locator("#scratch")).not.toBeFocused();
  await until(page, ["g", "p"], () => expect(page).toHaveURL(/\/posts$/, { timeout: 1000 }));
});

test("Ctrl or Cmd with / opens the help even while typing in a box", async ({ page }) => {
  await brain(page);
  await page.goto("/t/acme22/home");
  await expect(button(page)).toBeVisible();
  await page.evaluate(() => {
    const box = document.createElement("input");
    box.id = "scratch";
    document.body.append(box);
    box.focus();
  });
  await page.keyboard.type("?");
  await expect(help(page)).toHaveCount(0);
  await page.keyboard.press("Control+/");
  await expect(help(page)).toBeVisible();
  await expect(help(page).getByText("Show these shortcuts, also while typing")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(help(page)).toHaveCount(0);
});

test("the composer adds its own keys to the help", async ({ page }) => {
  await brain(page);
  await page.goto("/t/acme22/posts/new");
  await expect(button(page)).toBeVisible();
  await button(page).click();
  await expect(help(page).getByRole("heading", { name: "Writing a post" })).toBeVisible();
  await expect(help(page).getByText("Save the draft")).toBeVisible();
  await expect(help(page).getByRole("heading", { name: "Go to" })).toBeVisible();
});

test("a person can change or turn off a shortcut in Profile, and the keys and help follow", async ({ page }) => {
  await brain(page);
  await page.goto("/profile/shortcuts");
  await expect(page.getByRole("heading", { name: "Keyboard shortcuts", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Change shortcut for Home" }).click();
  await page.keyboard.press("q");
  await expect(page.getByRole("status").filter({ hasText: "Home is now Q" })).toBeVisible();

  // Saved in this browser: a reload reads the same key. The settings page fits a phone too.
  await page.reload();
  await expect(page.getByRole("button", { name: "Change shortcut for Home" })).toContainText("Q");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 800 });

  // G then Q goes Home, and G then H no longer does.
  await page.goto("/t/acme22/posts");
  await expect(button(page)).toBeVisible();
  await until(page, ["g", "q"], () => expect(page).toHaveURL(/\/home$/, { timeout: 1000 }));
  await page.goto("/t/acme22/posts");
  await expect(button(page)).toBeVisible();
  await page.keyboard.press("g");
  await page.keyboard.press("h");
  await expect(page).toHaveURL(/\/posts$/);

  // The help shows the changed key and links to the settings.
  await button(page).click();
  await expect(help(page).getByText("G then Q")).toBeVisible();
  await expect(help(page).getByText("G then H")).toHaveCount(0);
  await help(page).getByRole("link", { name: "Change shortcuts" }).click();
  await expect(page).toHaveURL(/\/profile\/shortcuts$/);

  // Backspace turns New post off, so N does nothing on Home.
  await page.getByRole("button", { name: "Change shortcut for Write a new post" }).click();
  await page.keyboard.press("Backspace");
  await expect(page.getByRole("button", { name: "Change shortcut for Write a new post" })).toContainText("Off");
  await page.goto("/t/acme22/home");
  await expect(button(page)).toBeVisible();
  await page.keyboard.press("n");
  await expect(page).toHaveURL(/\/t\/acme22\/home$/);
});

test("the Go to prefix itself can be changed, and the help and keys follow", async ({ page }) => {
  await brain(page);
  await page.goto("/profile/shortcuts");
  await page.getByRole("button", { name: "Change shortcut for Go to prefix" }).click();
  await page.keyboard.press("q");
  await expect(page.getByRole("status").filter({ hasText: "Go to prefix is now Q" })).toBeVisible();

  await page.goto("/t/acme22/home");
  await expect(button(page)).toBeVisible();
  await button(page).click();
  await expect(help(page).getByText("Q then P")).toBeVisible();
  await expect(help(page).getByText("G then P")).toHaveCount(0);
  await page.keyboard.press("Escape");

  // Q then P goes to Posts; G then P does nothing any more.
  await page.keyboard.press("q");
  await page.keyboard.press("p");
  await expect(page).toHaveURL(/\/posts$/);
  await page.goto("/t/acme22/home");
  await expect(button(page)).toBeVisible();
  await page.keyboard.press("g");
  await page.keyboard.press("p");
  await expect(page).toHaveURL(/\/t\/acme22\/home$/);
});
