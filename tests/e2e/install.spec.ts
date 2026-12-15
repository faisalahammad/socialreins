import { expect, test } from "@playwright/test";

// Kept apart from pwa.spec.ts, which turns the service worker on: in WebKit it would fetch the API past page.route's mocks.
const signedIn = async (page: import("@playwright/test").Page) => {
  const team = { id: "t1", name: "Acme", code: "acme22", role: "owner" };
  await page.route("**/auth/me", (route) => route.fulfill({ json: { id: "u1", email: "me@example.com", name: "Mira", username: null, current_team: team } }));
  await page.route("**/auth/passkeys", (route) => route.fulfill({ json: [{ id: "k1", name: "Phone", created_at: "2026-10-01T10:00:00Z", last_used_at: null }] }));
  await page.route("**/v1/teams", (route) => route.fulfill({ json: [team] }));
  await page.route(/\/v1\/(posts|social-sets|lists|connections)(\?.*)?$/, (route) => route.fulfill({ json: [] }));
};
const offer = (page: import("@playwright/test").Page) => page.locator("aside").getByRole("button", { name: "Install app" });

test("Install app always opens the steps for this system and browser, marked Your device, and any other can be picked", { tag: "@cross-browser" }, async ({ page, browserName }) => {
  await signedIn(page);
  await page.goto("/posts");
  // Not in the account menu.
  await page.locator("aside button[data-account]:visible").click();
  await expect(page.locator(".account-menu").getByRole("button", { name: "Install app" })).toHaveCount(0);
  await page.keyboard.press("Escape");

  await offer(page).click();
  const dialog = page.getByRole("dialog", { name: "Install SocialReins" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("opens in its own window");
  const guide = dialog.getByRole("region");
  const systems = dialog.getByRole("group", { name: "System" });
  const browsers = dialog.getByRole("group", { name: "Browser" });
  // The steps are for this device: its browser is known in every engine, its system is whatever runs the test.
  await expect(guide).toContainText("Your device");
  await expect(systems.getByRole("radio", { name: /your device/ })).toBeChecked();
  await expect(browsers.getByRole("radio", { name: /your browser/ })).toBeChecked();
  await expect(browsers.getByRole("radio", { name: /your browser/ })).toHaveAccessibleName(new RegExp(browserName === "webkit" ? "Safari" : browserName === "firefox" ? "Firefox" : "Chrome"));
  await expect(dialog.getByRole("button", { name: "Install now" })).toHaveCount(0);

  // Any other system and browser: the picker offers only the browsers that system has.
  await systems.getByRole("radio", { name: /^Mac/ }).check();
  await expect(browsers.locator("label")).toHaveText(["Safari", "Chrome", "Edge", "Brave or other", "Firefox"].map((n) => new RegExp(`^${n}`)));
  await browsers.getByRole("radio", { name: /^Safari/ }).check();
  await expect(guide).toHaveAccessibleName("Safari on a Mac");
  await expect(guide.getByRole("listitem")).toHaveCount(2);
  await expect(guide).toContainText("In the menu bar, choose File, then Add to Dock");
  await browsers.getByRole("radio", { name: /^Firefox/ }).check();
  await expect(guide).toContainText("Firefox cannot install web apps on a Mac");
  await expect(guide.getByRole("listitem")).toHaveCount(0);

  await systems.getByRole("radio", { name: /^iPhone or iPad/ }).check();
  // Firefox is on an iPhone too, so the browser stays picked.
  await expect(guide).toHaveAccessibleName("Firefox on an iPhone or iPad");
  await expect(guide).toContainText("Add to Home Screen");
  await browsers.getByRole("radio", { name: /^Safari/ }).check();
  await expect(guide).toContainText("Open as Web App");

  // The pickers work from the keyboard: an arrow moves to the next system, and a browser Android has is picked.
  await systems.getByRole("radio", { name: /^iPhone or iPad/ }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(systems.getByRole("radio", { name: /^Android/ })).toBeChecked();
  await expect(guide).toHaveAccessibleName("Chrome on Android");
  await expect(guide).toContainText("Install and create shortcut");
  await expect(browsers.getByRole("radio", { name: /^Samsung Internet/ })).toBeVisible();
  await systems.getByRole("radio", { name: /^Windows/ }).check();
  await browsers.getByRole("radio", { name: /^Edge/ }).check();
  await expect(guide).toContainText("App available");
  await systems.getByRole("radio", { name: /^Linux or ChromeOS/ }).check();
  await browsers.getByRole("radio", { name: /^Chrome/ }).check();
  await expect(guide).toContainText("Install page as app");

  // Back to this device in one step.
  await dialog.getByRole("button", { name: "Back to your device" }).click();
  await expect(guide).toContainText("Your device");
  await expect(dialog.getByRole("button", { name: "Back to your device" })).toHaveCount(0);

  // A click on the page behind does not close it; Done does, and the focus goes back.
  await page.mouse.click(5, 5);
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toBeHidden();
  await expect(offer(page)).toBeFocused();
});

test("inside another app's browser the dialog says it cannot install, offers Copy link, and still shows any other guide", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 339.0.3.12.91 (iPhone15,2; iOS 17_5_1; en_US; en; scale=3.00; 1179x2556; 619461904)",
    viewport: { width: 390, height: 844 },
    permissions: ["clipboard-read", "clipboard-write"],
    storageState: { cookies: [{ name: "sr_consent", value: "rejected", domain: "localhost", path: "/", expires: 4102444800, httpOnly: false, secure: false, sameSite: "Lax" }], origins: [] },
  });
  const page = await context.newPage();
  await signedIn(page);
  await page.goto("/profile");
  await page.getByRole("main").getByRole("button", { name: "Install app" }).click();
  const dialog = page.getByRole("dialog", { name: "Install SocialReins" });
  const guide = dialog.getByRole("region");
  await expect(guide).toHaveAccessibleName("A browser inside another app on an iPhone or iPad");
  await expect(guide).toContainText("Your device");
  await expect(guide).toContainText("cannot install apps. Open SocialReins in Safari first.");
  await expect(dialog.getByRole("group", { name: "Browser" }).getByRole("radio", { name: /your browser/ })).toHaveAccessibleName(/^In-app browser/);
  await guide.getByRole("button", { name: "Copy link" }).click();
  await expect(guide.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(new URL(baseURL!).origin);
  // Any other guide is one tap away.
  await dialog.getByRole("group", { name: "Browser" }).getByRole("radio", { name: /^Safari/ }).check();
  await expect(guide).toContainText("Add to Home Screen");
  await dialog.getByRole("group", { name: "System" }).getByRole("radio", { name: /^Android/ }).check();
  await dialog.getByRole("group", { name: "Browser" }).getByRole("radio", { name: /^In-app browser/ }).check();
  await expect(guide).toContainText("Open SocialReins in Chrome first.");
  await context.close();
});

test("the dialog fits a 360px phone without scrolling sideways", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await signedIn(page);
  await page.goto("/profile");
  await page.getByRole("main").getByRole("button", { name: "Install app" }).click();
  const dialog = page.getByRole("dialog", { name: "Install SocialReins" });
  for (const system of ["Android", "Windows", "iPhone or iPad"]) {
    await dialog.getByRole("group", { name: "System" }).getByRole("radio", { name: new RegExp(`^${system}`) }).check();
    expect(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth && d.getBoundingClientRect().right <= innerWidth), system).toBe(true);
  }
});

test("when Chrome offers its prompt, Install now is on this device's steps only and runs it", async ({ page }) => {
  await signedIn(page);
  await page.goto("/posts");
  // The app listens from the moment the shell has mounted, and a browser fires this event once the page is installable,
  // never before: so it is sent again until a listener takes it (taking it calls preventDefault, which makes dispatchEvent return false).
  await expect.poll(() =>
    page.evaluate(() => {
      const e = new Event("beforeinstallprompt", { cancelable: true });
      Object.assign(e, { prompt: async () => ((window as unknown as { prompted: boolean }).prompted = true) });
      return dispatchEvent(e);
    }),
  ).toBe(false);
  await offer(page).click();
  const dialog = page.getByRole("dialog", { name: "Install SocialReins" });
  const install = dialog.getByRole("button", { name: "Install now" });
  await expect(install).toBeVisible();
  await expect(dialog.getByRole("region")).toContainText("Or by hand");
  // Another device's steps cannot use this browser's prompt.
  await dialog.getByRole("group", { name: "System" }).getByRole("radio", { name: /^iPhone or iPad/ }).check();
  await expect(install).toHaveCount(0);
  await dialog.getByRole("button", { name: "Back to your device" }).click();
  await install.click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { prompted?: boolean }).prompted)).toBe(true);
  await expect(dialog).toBeHidden();
});

test("the sidebar offer is one small button, the icon alone on the collapsed rail; Profile has it too", { tag: "@cross-browser" }, async ({ page }) => {
  await signedIn(page);
  await page.goto("/posts");
  // One button: no card, no extra words, nothing to dismiss.
  await expect(offer(page)).toHaveText("Install app");
  await expect(page.locator("aside")).not.toContainText("with its own window");
  await expect(page.locator("aside").getByRole("button", { name: "Not now" })).toHaveCount(0);
  expect((await offer(page).boundingBox())!.height).toBeLessThanOrEqual(44);
  // Collapsed: the icon with its name as a tip, and it still opens the dialog.
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect(offer(page)).toHaveAttribute("data-tip", "Install app");
  expect((await offer(page).boundingBox())!.width).toBeLessThanOrEqual(48);
  await offer(page).click();
  const dialog = page.getByRole("dialog", { name: "Install SocialReins" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(offer(page)).toBeFocused();

  // The team address has settled, so the next navigation is not cut short.
  await page.waitForURL(/\/t\/acme22\/posts/);
  await page.goto("/profile");
  const install = page.getByRole("main").getByRole("region", { name: "Install app" }).getByRole("button", { name: "Install app" });
  await install.click();
  await expect(dialog.getByRole("group", { name: "Browser" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(install).toBeFocused();
});

for (const mode of ["standalone", "window-controls-overlay", "minimal-ui"]) {
  test(`never offers Install inside the installed app (${mode})`, { tag: "@cross-browser" }, async ({ page }) => {
    await page.addInitScript((m) => {
      const real = window.matchMedia.bind(window);
      window.matchMedia = (q: string) => (q.includes(`display-mode: ${m}`) ? ({ ...real(q), matches: true, media: q } as MediaQueryList) : real(q));
    }, mode);
    await signedIn(page);
    await page.goto("/posts");
    await expect(page.locator("aside button[data-account]:visible")).toBeVisible();
    await expect(page.getByRole("button", { name: "Install app" })).toHaveCount(0);
    await page.goto("/profile");
    await expect(page.getByRole("main").getByText("me@example.com")).toBeVisible();
    await expect(page.getByRole("button", { name: "Install app" })).toHaveCount(0);
  });
}

test("a tab stops offering Install once the app is installed: iOS home screen, getInstalledRelatedApps, or appinstalled on this device", { tag: "@cross-browser" }, async ({ page, context }) => {
  await signedIn(page);
  await page.goto("/posts");
  await expect(offer(page)).toBeVisible();
  // appinstalled fired here: gone, and still gone after a reload.
  await page.evaluate(() => dispatchEvent(new Event("appinstalled")));
  await expect(offer(page)).toHaveCount(0);
  await page.reload();
  await expect(page.locator("aside button[data-account]:visible")).toBeVisible();
  await expect(offer(page)).toHaveCount(0);

  // The browser says the app is installed.
  const other = await context.newPage();
  await other.addInitScript(() => {
    localStorage.removeItem("app-installed");
    Object.defineProperty(navigator, "getInstalledRelatedApps", { value: async () => [{ platform: "webapp" }] });
  });
  await signedIn(other);
  await other.goto("/posts");
  await expect(other.locator("aside button[data-account]:visible")).toBeVisible();
  await expect(offer(other)).toHaveCount(0);

  // The iOS home screen app.
  const ios = await context.newPage();
  await ios.addInitScript(() => {
    localStorage.removeItem("app-installed");
    Object.defineProperty(navigator, "standalone", { value: true });
  });
  await signedIn(ios);
  await ios.goto("/posts");
  await expect(ios.locator("aside button[data-account]:visible")).toBeVisible();
  await expect(offer(ios)).toHaveCount(0);
});
