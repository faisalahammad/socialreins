import { generateKeyPairSync } from "node:crypto";
import { expect, test } from "@playwright/test";

const user = { id: "1", email: "someone@example.com", name: "someone", username: null, current_team: { id: "t1", name: "Acme", code: "acme22", role: "owner" } };

test("passkey sign-in with a virtual authenticator goes to the app", async ({ page, context }) => {
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true },
  });
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  await cdp.send("WebAuthn.addCredential", {
    authenticatorId,
    credential: {
      credentialId: Buffer.from("cred-1").toString("base64"),
      isResidentCredential: true,
      rpId: "localhost",
      privateKey: privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"),
      userHandle: Buffer.from("user-1").toString("base64"),
      signCount: 0,
    },
  });
  await page.route("**/auth/passkeys/login/start", (route) =>
    route.fulfill({
      json: {
        challenge_id: "c1",
        options: { publicKey: { challenge: "3q2-7w", rpId: "localhost", allowCredentials: [], userVerification: "preferred" } },
      },
    }),
  );
  let finish: { challenge_id: string; credential: { rawId: string; response: Record<string, string> } } | undefined;
  await page.route("**/auth/passkeys/login/finish", (route) => {
    finish = route.request().postDataJSON();
    return route.fulfill({ json: user });
  });
  await page.route("**/auth/me", (route) => route.fulfill({ json: user }));
  await page.goto("/login");
  await page.getByRole("button", { name: "Login with a passkey" }).click();
  await expect(page).toHaveURL("/t/acme22/home");
  expect(finish?.challenge_id).toBe("c1");
  expect(finish?.credential.rawId).toBe(Buffer.from("cred-1").toString("base64url"));
  expect(finish?.credential.response.userHandle).toBe(Buffer.from("user-1").toString("base64url"));
  const clientData = JSON.parse(Buffer.from(finish!.credential.response.clientDataJSON!, "base64url").toString());
  expect(clientData).toMatchObject({ type: "webauthn.get", challenge: "3q2-7w" });
});

test("passkey sign-in explains a rate limit", async ({ page }) => {
  await page.route("**/auth/passkeys/login/start", (route) =>
    route.fulfill({ status: 429, json: { error: "rate_limited" } }),
  );
  await page.goto("/login");
  await page.getByRole("button", { name: "Login with a passkey" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Too many attempts" })).toBeVisible();
});

test("passkey button is hidden without WebAuthn", async ({ page }) => {
  await page.addInitScript(() => {
    // @ts-expect-error simulating a browser without WebAuthn
    delete window.PublicKeyCredential;
  });
  await page.goto("/login");
  await expect(page.getByRole("link", { name: "Login with Email" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Login with a passkey" })).toHaveCount(0);
});

test("a cancelled passkey prompt is a quiet status, not an alert", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.credentials.get = () => Promise.reject(new DOMException("cancelled", "NotAllowedError"));
  });
  await page.route("**/auth/passkeys/login/start", (route) =>
    route.fulfill({ json: { challenge_id: "c1", options: { publicKey: { challenge: "3q2-7w", allowCredentials: [] } } } }),
  );
  await page.goto("/login");
  await page.getByRole("button", { name: "Login with a passkey" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Passkey sign-in was cancelled" })).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "Passkey sign-in was cancelled" })).toHaveCount(0);
});

test("Continue with Google shows only when brain offers it, and starts at brain", async ({ page }) => {
  await page.route("**/auth/providers", (route) => route.fulfill({ json: { google: true } }));
  await page.goto("/login");
  const google = page.getByRole("link", { name: "Continue with Google" });
  await expect(google).toHaveAttribute("href", /\/auth\/google\/start\?next=%2Ft%2F_%2Fhome&mode=login$/);
  // Passkey first, then Google, then the email link.
  const passkeyTop = (await page.getByRole("button", { name: "Login with a passkey" }).boundingBox())!.y;
  expect(passkeyTop).toBeLessThan((await google.boundingBox())!.y);

  await page.unrouteAll();
  await page.route("**/auth/providers", (route) => route.fulfill({ json: { google: false } }));
  await page.reload();
  await expect(page.getByRole("link", { name: "Login with Email" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Continue with Google" })).toHaveCount(0);
});

test("Continue with Google stays hidden when brain can't say", { tag: "@cross-browser" }, async ({ page }) => {
  await page.route("**/auth/providers", (route) => route.fulfill({ status: 500 }));
  await page.goto("/login");
  await expect(page.getByRole("link", { name: "Login with Email" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Continue with Google" })).toHaveCount(0);
});

test("sign up explains a Google account with no account yet, and starts Google without login mode", async ({ page }) => {
  await page.route("**/auth/providers", (route) => route.fulfill({ json: { google: true } }));
  await page.goto("/signup?error=no_account");
  await expect(page.getByText(/no account for that Google sign-in/)).toHaveAttribute("role", "alert");
  await expect(page.getByRole("link", { name: "Continue with Google" })).toHaveAttribute("href", /\/auth\/google\/start\?next=%2Ft%2F_%2Fhome$/);
});

test("sign up shows a Google sign-up brain put on the waitlist as a status, then drops the param", async ({ page }) => {
  await page.goto("/signup?waitlisted=1&next=%2Fposts");
  const note = page.getByRole("status").filter({ hasText: "You're on the waitlist." });
  await expect(note).toHaveText("You're on the waitlist. We'll email you when your invite is ready.");
  await expect(page).toHaveURL("/signup?next=%2Fposts");
  await expect(note).toBeVisible();
  await expect(page.locator(".waitlist-error")).toHaveCount(0);
});

test("login explains Google and closed sign-up errors", { tag: "@cross-browser" }, async ({ page }) => {
  await page.goto("/login?error=google_failed");
  await expect(page.getByRole("alert").filter({ hasText: "Google sign-in didn't finish" })).toBeVisible();
  await page.goto("/login?error=registration_disabled");
  await expect(page.getByRole("alert").filter({ hasText: "SocialReins Cloud is by invitation for now" })).toBeVisible();
});

test("only sign up shows the terms, and neither page has a password field", { tag: "@cross-browser" }, async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Terms" })).toHaveCount(0);
  await page.goto("/login/email");
  await expect(page.getByRole("link", { name: "Terms" })).toHaveCount(0);
  await page.goto("/signup/email");
  await expect(page.getByRole("link", { name: "Terms" })).toHaveAttribute("href", "/terms");
  await page.goto("/signup");
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Terms" })).toHaveAttribute("href", "/terms");
  await expect(page.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");
});

test("login passes a safe next path to Google and drops an unsafe one", { tag: "@cross-browser" }, async ({ page }) => {
  await page.route("**/auth/providers", (route) => route.fulfill({ json: { google: true } }));
  await page.goto("/login?next=%2Finvitations%2Fabc");
  await expect(page.getByRole("link", { name: "Continue with Google" })).toHaveAttribute("href", /\/auth\/google\/start\?next=%2Finvitations%2Fabc&mode=login$/);
  for (const bad of ["%2F%2Fevil.com", "https%3A%2F%2Fevil.com", "%2F%5Cevil.com"]) {
    await page.goto(`/login?next=${bad}`);
    await expect(page.getByRole("link", { name: "Continue with Google" })).toHaveAttribute("href", /\/auth\/google\/start\?next=%2Ft%2F_%2Fhome&mode=login$/);
  }
});

test("Continue with Google appears after one retry when the first providers call fails", async ({ page }) => {
  let calls = 0;
  await page.route("**/auth/providers", (route) => (++calls === 1 ? route.abort("failed") : route.fulfill({ json: { google: true } })));
  await page.goto("/login");
  await expect(page.getByRole("link", { name: "Continue with Google" })).toBeVisible({ timeout: 6000 });
  expect(calls).toBe(2);
});

test("sign up says plainly when sign-up is by invitation and points to the waitlist, and says nothing when it is open", async ({ page }) => {
  await page.route("**/auth/providers", (route) => route.fulfill({ json: { google: true, signup: "closed" } }));
  await page.goto("/signup");
  const note = page.getByRole("status").filter({ hasText: "SocialReins Cloud is by invitation for now." });
  await expect(note).toBeVisible();
  await expect(note.getByRole("link", { name: "Join the waitlist" })).toHaveAttribute("href", "/#waitlist");
  // Cloud speaks as the service: nobody signing up there has a server to ask about.
  await expect(note).toContainText("we'll email you");
  await expect(note).not.toContainText("whoever runs this server");
  // Invited and approved emails still sign up, so the ways in stay.
  await expect(page.getByRole("link", { name: "Sign up with Email" })).toBeVisible();

  await page.unrouteAll();
  await page.route("**/auth/providers", (route) => route.fulfill({ json: { google: true, signup: "domains" } }));
  await page.reload();
  await expect(page.getByRole("status").filter({ hasText: "SocialReins Cloud is by invitation for now." })).toBeVisible();

  await page.unrouteAll();
  await page.route("**/auth/providers", (route) => route.fulfill({ json: { google: true, signup: "open" } }));
  await page.reload();
  await expect(page.getByRole("link", { name: "Continue with Google" })).toBeVisible();
  await expect(page.getByText("Join the waitlist")).toHaveCount(0);

  // The login page never says it.
  await page.unrouteAll();
  await page.route("**/auth/providers", (route) => route.fulfill({ json: { google: true, signup: "closed" } }));
  await page.goto("/login");
  await expect(page.getByRole("link", { name: "Continue with Google" })).toBeVisible();
  await expect(page.getByText("by invitation for now")).toHaveCount(0);
});

test("a server whose mail only goes to its log says so on the sign-in page", async ({ page }) => {
  await page.route("**/auth/providers", (route) => route.fulfill({ json: { google: false, mail: false } }));
  await page.goto("/login");
  await expect(page.getByTestId("mail-off")).toContainText("Email is not set up on this server");
  await expect(page.getByTestId("mail-off")).toContainText("Ask the administrator of this server to set up email.");
});

test("no mail note when mail works or brain does not say", async ({ page }) => {
  for (const json of [{ google: false, mail: true }, { google: false }]) {
    await page.route("**/auth/providers", (route) => route.fulfill({ json }));
    await page.goto("/login");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByTestId("mail-off")).toHaveCount(0);
  }
});
