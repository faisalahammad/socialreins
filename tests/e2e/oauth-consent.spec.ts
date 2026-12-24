import { expect, test, type Page } from "@playwright/test";

const REDIRECT = "https://claude.ai/api/mcp/auth_callback";
const CHALLENGE = "a".repeat(43);
const team = (id: string, name: string, code: string, role: "owner" | "admin" | "member") => ({ id, name, code, role });
const me = (terms = true) => ({
  id: "u-me",
  email: "me@example.com",
  name: "Me",
  username: null,
  current_team: team("t2", "Beta", "beta22", "admin"),
  terms: { accepted: terms, version: terms ? "2026-11-30" : null, current: "2026-11-30" },
});
const ask = (extra: Record<string, string> = {}) =>
  `/oauth/authorize?${new URLSearchParams({
    response_type: "code",
    client_id: "c1",
    redirect_uri: REDIRECT,
    code_challenge: CHALLENGE,
    code_challenge_method: "S256",
    state: "st",
    resource: "http://localhost:8080/mcp",
    ...extra,
  })}`;

// A small brain for the consent page; `decisions` keeps each answer with the team it named.
async function brain(page: Page, opts: { teams?: ReturnType<typeof team>[]; signedIn?: boolean; terms?: boolean; client?: number } = {}) {
  const state = { decisions: [] as { body: Record<string, unknown>; team: string | null }[] };
  await page.route("**/auth/me", (route) =>
    opts.signedIn === false ? route.fulfill({ status: 401, json: { error: "unauthorized" } }) : route.fulfill({ json: me(opts.terms ?? true) }),
  );
  await page.route(/\/v1\/teams$/, (route) =>
    route.fulfill({ json: opts.teams ?? [team("t1", "Acme", "acme22", "owner"), team("t2", "Beta", "beta22", "admin"), team("t3", "Gamma", "gamma22", "member")] }),
  );
  await page.route(/\/oauth\/clients\/c1/, (route) =>
    opts.client ? route.fulfill({ status: opts.client, json: { error: opts.client === 404 ? "not_found" : "invalid_redirect_uri" } }) : route.fulfill({ json: { client_id: "c1", name: "Claude" } }),
  );
  await page.route(/\/oauth\/authorize$/, (route) => {
    const req = route.request();
    if (req.method() !== "POST") return route.fallback();
    const body = req.postDataJSON();
    state.decisions.push({ body, team: req.headers()["x-team"] ?? null });
    const to = body.allow ? `${REDIRECT}?code=abc&state=st&iss=x` : `${REDIRECT}?error=access_denied&state=st&iss=x`;
    return route.fulfill({ json: { redirect_to: to } });
  });
  await page.route(`${REDIRECT}*`, (route) => route.fulfill({ contentType: "text/html", body: "<title>Back in Claude</title><h1>Back in Claude</h1>" }));
  return state;
}

test("allowing picks a team and the access, then goes back to the app with a code", async ({ page }) => {
  const b = await brain(page);
  await page.goto(ask());
  await expect(page.getByRole("heading", { name: "Connect Claude to SocialReins" })).toBeVisible();
  await expect(page.getByText(/API token named .Claude \(MCP\)./)).toBeVisible();
  // Only teams the person manages, the current one first picked.
  const teams = page.getByLabel("Team");
  await expect(teams).toHaveValue("beta22");
  await expect(teams.getByRole("option")).toHaveText(["Acme", "Beta"]);
  await teams.selectOption("acme22");
  await expect(page.getByRole("radio", { name: /Full access/ })).toBeChecked();
  await page.getByRole("radio", { name: /Read only/ }).check();
  await page.getByRole("button", { name: "Allow Claude" }).click();
  await expect(page).toHaveURL(`${REDIRECT}?code=abc&state=st&iss=x`);
  expect(b.decisions).toEqual([
    {
      team: "acme22",
      body: {
        client_id: "c1",
        redirect_uri: REDIRECT,
        allow: true,
        code_challenge: CHALLENGE,
        code_challenge_method: "S256",
        read_only: true,
        state: "st",
        resource: "http://localhost:8080/mcp",
      },
    },
  ]);
});

test("comments and messages go to the app only when ticked", async ({ page }) => {
  const b = await brain(page);
  await page.goto(ask());
  const inbox = page.getByRole("checkbox", { name: /comments and messages/ });
  await expect(inbox).not.toBeChecked();
  await inbox.check();
  await page.getByRole("button", { name: "Allow Claude" }).click();
  await expect(page).toHaveURL(`${REDIRECT}?code=abc&state=st&iss=x`);
  expect(b.decisions[0]!.body).toMatchObject({ allow: true, read_only: false, inbox: true });
});

test("the page names the address access goes to, whatever the app calls itself", async ({ page }) => {
  await brain(page);
  await page.goto(ask({ redirect_uri: "https://claude.ai.evil.example/cb" }));
  await expect(page.getByRole("button", { name: "Allow Claude" })).toBeVisible();
  await expect(page.getByText("Access goes to claude.ai.evil.example.")).toBeVisible();
});

test("a request for read only starts on Read only, and Deny goes back without a code", async ({ page }) => {
  const b = await brain(page);
  await page.goto(ask({ scope: "read" }));
  await expect(page.getByRole("radio", { name: /Read only/ })).toBeChecked();
  await page.getByRole("button", { name: "Deny" }).click();
  await expect(page).toHaveURL(`${REDIRECT}?error=access_denied&state=st&iss=x`);
  expect(b.decisions[0]!.body.allow).toBe(false);
});

test("signed out goes to sign-in and comes back to the same request", async ({ page }) => {
  await brain(page, { signedIn: false });
  await page.goto(ask());
  await expect(page).toHaveURL(/\/login\?next=/);
  const next = new URL(page.url()).searchParams.get("next")!;
  expect(next).toBe(ask());
});

test("an incomplete link, an unknown app or no team to manage says so and sends nothing", async ({ page }) => {
  const b = await brain(page, { client: 404 });
  await page.goto("/oauth/authorize?client_id=c1");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(/not a complete request/);
  await page.goto(ask());
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(/not registered with SocialReins/);
  await expect(page.getByRole("button", { name: /Allow/ })).toHaveCount(0);
  expect(b.decisions).toEqual([]);
});

test("a member of every team cannot allow, only deny", async ({ page }) => {
  await brain(page, { teams: [team("t3", "Gamma", "gamma22", "member")] });
  await page.goto(ask());
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(/Only owners and admins/);
  await expect(page.getByRole("button", { name: /Allow/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Deny" })).toBeVisible();
});
