import { defineConfig, devices } from "@playwright/test";

// Serves the production build; run `npm run build` first. E2E_PORT moves the server off :3000 (another dev server may hold it);
// every test reaches the app through baseURL, never a literal address.
const port = process.env.E2E_PORT ?? "3000";
const origin = `http://localhost:${port}`;
// A second server of the same build with the edition left to the address (lib/edition.ts): localhost is a self-hosted install's address, so
// tests/e2e/self-host.spec.ts, the only spec that uses it (its baseURL is this port plus one), sees what a self-hosted install serves. The first
// server is Cloud's pages (SOCIALREINS_EDITION=cloud), which is what every other spec was written for.
const selfPort = String(Number(port) + 1);
const selfOrigin = `http://localhost:${selfPort}`;
const server = { BRAIN_URL: "http://localhost:8080", INDEXNOW_KEY: "e2e-indexnow-key", GA_MEASUREMENT_ID: "G-E2ETEST01" };
export default defineConfig({
  testDir: "tests/e2e",
  // Run each test on its own so Playwright can spread a file's tests across the four workers. Files that answer
  // brain's public routes with a stand-in server on port 8080 opt out with mode "default" (one worker each).
  fullyParallel: true,
  // CI tries a failed test once more: a slow runner then costs seconds, not a rerun of the job and a skipped deploy. A real
  // break fails twice, and a test that passed on the second try is listed as "flaky" in the job log, to be fixed.
  retries: process.env.CI ? 1 : 0,
  // The service worker is off unless a test turns it on (tests/e2e/pwa.spec.ts): it would route page loads past page.route mocks.
  // Every test starts with the cookie banner already answered (Reject), so it never covers the page; tests/e2e/consent.spec.ts starts clean.
  use: {
    baseURL: origin,
    trace: "retain-on-failure",
    serviceWorkers: "block",
    storageState: { cookies: [{ name: "sr_consent", value: "rejected", domain: "localhost", path: "/", expires: 4102444800, httpOnly: false, secure: false, sameSite: "Lax" }], origins: [] },
  },
  webServer: [
    { command: "npm run start", url: origin, reuseExistingServer: !process.env.CI, env: { PORT: port, SOCIALREINS_EDITION: "cloud", ...server } },
    // `url` is a page the server answers 200 itself: its `/` is a redirect.
    { command: "npm run start", url: `${selfOrigin}/version`, reuseExistingServer: !process.env.CI, env: { PORT: selfPort, SOCIALREINS_EDITION: "", ...server } },
  ],
  // Chromium runs everything. WebKit and Firefox run only the tests tagged `@cross-browser`: the paths where an engine
  // difference (focus rings, date inputs, `dialog`, clipboard permissions, downloads, scrolling a row into view) would
  // otherwise ship unnoticed. Safari is the engine with no Chromium fallback, so it needs the most care.
  //
  // Chromium-only, and the reason a test may not carry the tag:
  // - login.spec.ts "passkey sign-in with a virtual authenticator": Playwright's virtual authenticator is a Chrome
  //   DevTools Protocol feature, and WebKit and Firefox have no equivalent. The passkey round trip stays Chromium's;
  //   every other login test runs on all three.
  // Untagged CDP specs (pwa.spec.ts, security.spec.ts's CSP tests, welcome.spec.ts's passkey ones) stay Chromium for
  // the same reason. Reading the clipboard back is also Chromium's, so api-tokens.spec.ts asserts the button's Copied
  // state everywhere and the pasted text only on Chromium.
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    // The two engines start and render slower than Chromium on a shared runner (a cold Firefox took more than the default 5 seconds
    // to show a first list twice on main): an assertion waits for its condition, so a longer ceiling costs nothing when it holds.
    { name: "webkit", use: { ...devices["Desktop Safari"] }, grep: /@cross-browser/, expect: { timeout: 10_000 } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] }, grep: /@cross-browser/, expect: { timeout: 10_000 } },
  ],
});
