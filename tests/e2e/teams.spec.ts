import { expect, test, type Page } from "@playwright/test";

type Role = "owner" | "admin" | "member";
const acme = (role: Role) => ({ id: "t1", name: "Acme", code: "acme22", role });
const me = (role: Role, extra = {}) => ({
  id: "u-me",
  email: "me@example.com",
  name: "Me",
  username: null,

  current_team: acme(role),
  ...extra,
});
const members = (role: Role) => [
  { id: "u-olive", name: "Olive", email: "olive@example.com", role: "owner", joined_at: "2026-10-01T10:00:00Z" },
  { id: "u-me", name: "Me", email: "me@example.com", role, joined_at: "2026-10-02T10:00:00Z" },
  { id: "u-max", name: "Max", email: "max@example.com", role: "member", joined_at: "2026-10-03T10:00:00Z" },
];
const invitation = {
  id: "i1",
  email: "new@example.com",
  role: "member",
  invited_by: "u-me",
  expires_at: "2026-11-04T10:00:00Z",
  created_at: "2026-10-28T10:00:00Z",
};

async function signedIn(page: Page, role: Role) {
  const loads = { invitations: 0 };
  await page.route("**/auth/me", (route) => route.fulfill({ json: me(role) }));
  await page.route("**/v1/team/members", (route) => route.fulfill({ json: members(role) }));
  await page.route("**/v1/team/invitations", (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    loads.invitations++;
    return route.fulfill({ json: [invitation] });
  });
  return loads;
}

test("app shows the team switcher, switches and creates a team", async ({ page }) => {
  // Like brain, the answer is the team the call names.
  const named: Record<string, object> = {
    beta33: { id: "t2", name: "Beta", code: "beta33", role: "member" },
    gamma4: { id: "t3", name: "Gamma", code: "gamma4", role: "owner" },
  };
  await page.route("**/auth/me", (route) => {
    const team = named[route.request().headers()["x-team"] ?? ""];
    return route.fulfill({ json: me("owner", team ? { current_team: team } : {}) });
  });
  await page.route("**/v1/teams", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ json: [acme("owner"), { id: "t2", name: "Beta", code: "beta33", role: "member" }] })
      : route.fulfill({ status: 201, json: { id: "t3", name: route.request().postDataJSON().name, code: "gamma4", role: "owner" } }),
  );
  let switched: unknown;
  await page.route("**/v1/current-team", (route) => {
    switched = route.request().postDataJSON();
    return route.fulfill({ json: { id: "t2", name: "Beta", code: "beta33", role: "member" } });
  });
  // The plan in the team's menu: this team has none.
  await page.route(/\/v1\/team\/billing$/, (route) => route.fulfill({ json: { enabled: true, plan: null, limits: {}, usage: { accounts: 0, members: 1 } } }));
  await page.goto("/home");
  // The team switcher is in the top bar; the sidebar has none. The plan is in its menu.
  const side = page.locator("header button[popovertarget=team-menu]");
  await expect(page.locator("aside button[popovertarget=team-menu]")).toHaveCount(0);
  await expect(page.locator("aside").getByRole("link", { name: "SocialReins" })).toHaveAttribute("href", "/t/acme22/home");
  await expect(side).toContainText("Acme");
  await side.click();
  const team = page.locator("#team-menu");
  await expect(team.getByText("No plan")).toBeVisible();
  await expect(team.getByRole("button", { name: /Acme/ })).toHaveAttribute("aria-current", "true");
  await expect(team.getByRole("link", { name: "Manage team" })).toHaveAttribute("href", "/t/acme22/team");
  await team.getByRole("button", { name: /Beta/ }).click();
  await expect(page.getByText("Switched to Beta.")).toBeFocused();
  expect(switched).toEqual({ team_id: "t2" });
  await expect(side).toContainText("Beta");

  await team.getByRole("button", { name: "New team" }).click();
  await expect(page.getByLabel("New team name")).toBeFocused();
  await page.getByLabel("New team name").fill("Gamma");
  await page.getByRole("button", { name: "Create team" }).click();
  await expect(page.getByText("Created Gamma. It is now your current team.")).toBeFocused();
  await expect(side).toContainText("Gamma");
  await page.keyboard.press("Escape");
  await expect(team).toBeHidden();
});

test("a long team name is cut short in the top bar, a long email stays inside the sidebar", async ({ page }) => {
  const long = "Bytech Social Media Marketing Agency International";
  await page.route("**/auth/me", (route) =>
    route.fulfill({ json: me("owner", { email: "someone.with.a.really.long.address@example-company.com", current_team: { id: "t1", name: long, code: "acme22", role: "owner" } }) }),
  );
  await page.route("**/v1/teams", (route) =>
    route.fulfill({ json: [{ id: "t1", name: long, code: "acme22", role: "owner" }, { id: "t2", name: `${long} Second Office`, code: "beta33", role: "member" }] }),
  );
  await page.goto("/home");
  const button = page.locator("header button[popovertarget=team-menu]");
  await expect(button).toContainText(long);
  await button.click();
  const panel = await page.locator("#team-menu").boundingBox();
  expect(panel!.x + panel!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  // Both names are cut short: the team's fits the page, the account's fits the sidebar.
  const [team, account, aside] = await Promise.all([button.boundingBox(), page.locator("aside button[data-account]:visible").boundingBox(), page.locator("aside").boundingBox()]);
  expect(team!.x + team!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(account!.x + account!.width).toBeLessThanOrEqual(aside!.x + aside!.width);
});

test("app explains when sign-in can't be checked", async ({ page }) => {
  await page.route("**/auth/me", (route) => route.fulfill({ status: 500 }));
  await page.goto("/home");
  await expect(page.getByRole("alert").filter({ hasText: "Sign-in couldn't be checked." })).toBeVisible();
});

test("team page sends a signed-out visitor to login", async ({ page }) => {
  await page.route("**/auth/me", (route) => route.fulfill({ status: 401, json: { error: "unauthorized" } }));
  await page.goto("/team");
  await expect(page).toHaveURL("/login");
});

test("an admin manages members and invitations but can't touch owners or delete the team", { tag: "@cross-browser" }, async ({ page }) => {
  const loads = await signedIn(page, "admin");
  const calls: string[] = [];
  await page.route("**/v1/team/members/*", (route) => {
    const req = route.request();
    calls.push(`${req.method()} ${new URL(req.url()).pathname} ${req.postData() ?? ""}`);
    return req.method() === "PATCH"
      ? route.fulfill({ json: { ...members("admin")[2], role: "admin" } })
      : route.fulfill({ status: 204 });
  });
  await page.route("**/v1/team/invitations", (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    const body = route.request().postDataJSON();
    return body.email === "dup@example.com"
      ? route.fulfill({ status: 409, json: { error: "already_member" } })
      : route.fulfill({ status: 201, json: { ...invitation, id: "i2", email: body.email, role: body.role } });
  });
  await page.route("**/v1/team/invitations/i1", (route) => route.fulfill({ status: 204 }));
  await page.goto("/team");

  await expect(page.getByText("You are an admin of Acme.")).toBeVisible();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Acme");
  await expect(page.getByRole("heading", { name: "Delete team" })).toHaveCount(0);
  const tabs = page.getByRole("navigation", { name: "Team" });
  await expect(tabs.getByRole("link", { name: "Danger zone" })).toHaveCount(0);
  await tabs.getByRole("link", { name: "Members" }).click();
  await expect(page).toHaveURL("/t/acme22/team/members");
  await expect(page.getByRole("button", { name: "Remove Olive" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Leave team" })).toBeVisible();
  const role = page.getByLabel("Role for Max", { exact: true });
  await expect(role.locator("option")).toHaveText(["Admin", "Member"]);
  await role.selectOption("admin");
  await page.getByRole("button", { name: "Change role for Max" }).click();
  await expect(page.getByText("Max is now admin.")).toBeFocused();
  await expect.poll(() => loads.invitations).toBe(2);

  // Removing asks in a dialog; Cancel gives the focus back.
  await page.getByRole("button", { name: "Remove Max" }).click();
  const ask = page.getByRole("dialog", { name: "Remove member" });
  await expect(ask.getByRole("button", { name: "Yes, remove" })).toBeFocused();
  await ask.getByRole("button", { name: "Cancel" }).click();
  await expect(ask).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Remove Max" })).toBeFocused();
  await page.getByRole("button", { name: "Remove Max" }).click();
  await expect(page.getByRole("button", { name: "Yes, remove" })).toHaveAccessibleDescription("Remove Max from the team?");
  await page.getByRole("button", { name: "Yes, remove" }).click();
  await expect(page.getByText("Max was removed from the team.")).toBeFocused();
  await expect.poll(() => loads.invitations).toBe(3);
  expect(calls).toEqual(['PATCH /v1/team/members/u-max {"role":"admin"}', "DELETE /v1/team/members/u-max "]);

  // Add member is a dialog, not a form on the page.
  await expect(page.getByLabel("Email", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Add member" }).click();
  const dialog = page.getByRole("dialog", { name: "Add member" });
  await expect(dialog.getByLabel("Email")).toBeFocused();
  await dialog.getByLabel("Email").fill("dup@example.com");
  await dialog.getByRole("button", { name: "Send invitation" }).click();
  await expect(dialog.getByRole("alert").filter({ hasText: "already in this team" })).toBeVisible();
  await dialog.getByLabel("Email").fill("pal@example.com");
  await dialog.getByLabel("Role", { exact: true }).selectOption("admin");
  await dialog.getByRole("button", { name: "Send invitation" }).click();
  await expect(page.getByText("Invitation sent to pal@example.com.")).toBeFocused();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Revoke the invitation for new@example.com" }).click();
  await page.getByRole("dialog", { name: "Revoke invitation" }).getByRole("button", { name: "Yes, revoke" }).click();
  await expect(page.getByText("The invitation for new@example.com was revoked.")).toBeFocused();
  await expect(page.getByText("pal@example.com", { exact: true })).toBeVisible();
});

test("a member sees no management controls and can leave", async ({ page }) => {
  await signedIn(page, "member");
  let left = "";
  await page.route("**/v1/team/members/*", (route) => {
    left = `${route.request().method()} ${new URL(route.request().url()).pathname}`;
    return route.fulfill({ status: 204 });
  });
  await page.route("**/v1/teams", (route) => route.fulfill({ json: [acme("member")] }));
  await page.goto("/team");
  await expect(page.getByText("You are a member of Acme.")).toBeVisible();
  // General shows a member the team's address, with nothing to change.
  await expect(page.getByRole("region", { name: "Name and address" })).toContainText("/t/acme22");
  await expect(page.getByRole("region", { name: "Name and address" }).getByRole("textbox")).toHaveCount(0);
  // A member's tabs hold only what a member can open, in each menu: Developers has nothing for a member, so it is not offered.
  await expect(page.getByRole("navigation", { name: "Team" }).getByRole("link")).toHaveText(["General", "Members", "Plans"]);
  await page.goto("/team/approvals");
  await expect(page.getByRole("navigation", { name: "Publishing rules" }).getByRole("link")).toHaveText(["Client review", "AI"]);
  await expect(page.getByRole("navigation", { name: "App" }).getByRole("link", { name: "Developers", exact: true })).toHaveCount(0);
  await page.goto("/team");
  await page.goto("/team/members");
  await expect(page.getByRole("heading", { name: "Pending invitations" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add member" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Remove/ })).toHaveCount(0);
  await expect(page.getByRole("combobox")).toHaveCount(0);
  await page.getByRole("button", { name: "Leave team" }).click();
  await page.getByRole("button", { name: "Yes, leave" }).click();
  await expect(page).toHaveURL("/t/acme22/home");
  expect(left).toBe("DELETE /v1/team/members/u-me");
});

test("the last owner leaving is explained", async ({ page }) => {
  await signedIn(page, "owner");
  await page.route("**/v1/team/members/*", (route) => route.fulfill({ status: 409, json: { error: "last_owner" } }));
  await page.goto("/team/members");
  await page.getByRole("button", { name: "Leave team" }).click();
  await page.getByRole("button", { name: "Yes, leave" }).click();
  // Said in the dialog, which stays open.
  const ask = page.getByRole("dialog", { name: "Leave team" });
  await expect(ask.getByRole("alert").filter({ hasText: "at least one owner" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Leave team" })).toBeFocused();
});

test("an owner deletes the team after typing its name, signing in again when needed", async ({ page }) => {
  await signedIn(page, "owner");
  const bodies: unknown[] = [];
  await page.route("**/v1/team", (route) => {
    if (route.request().method() !== "DELETE") return route.fallback();
    bodies.push(route.request().postDataJSON());
    return bodies.length === 1
      ? route.fulfill({ status: 403, json: { error: "reauth_required" } })
      : bodies.length === 2
        ? route.fulfill({ status: 409, json: { error: "last_team" } })
        : route.fulfill({ status: 204 });
  });
  await page.route("**/v1/teams", (route) => route.fulfill({ json: [acme("owner")] }));
  await page.goto("/team");
  await expect(page.getByText("You are an owner of Acme.")).toBeVisible();
  // Save name turns primary only once the name changes.
  const save = page.getByRole("button", { name: "Save name" });
  await expect(save).toHaveClass(/btn-secondary/);
  await page.getByLabel("Name", { exact: true }).fill("Acme Two");
  await expect(save).toHaveClass(/btn-primary/);
  await page.getByRole("navigation", { name: "Team" }).getByRole("link", { name: "Danger zone" }).click();
  await expect(page).toHaveURL("/t/acme22/team/danger");
  // Deleting is a dialog that asks for the team's name.
  await expect(page.getByLabel("Type Acme to confirm")).toHaveCount(0);
  await page.getByRole("region", { name: "Delete team" }).getByRole("button", { name: "Delete team" }).click();
  const danger = page.getByRole("dialog", { name: "Delete Acme" });
  const del = danger.getByRole("button", { name: "Delete team" });
  await expect(del).toHaveClass(/btn-danger-outline/);
  await expect(del).toBeDisabled();
  await page.getByLabel("Type Acme to confirm").fill("Acm");
  await expect(del).toBeDisabled();
  await page.getByLabel("Type Acme to confirm").fill("Acme");
  await expect(del).toHaveClass(/btn-danger-solid/);
  await del.click();
  // brain wants a fresh sign-in: Confirm it's you takes the dialog's place, and the delete goes again by itself.
  await page.route("**/auth/link/me", (route) => route.fulfill({ status: 202, json: { status: "sent" } }));
  const reauth = page.getByRole("dialog", { name: "Confirm it's you" });
  await expect(reauth).toContainText("Confirm it's you to delete the team.");
  await expect(danger).toBeHidden();
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
  await reauth.getByRole("button", { name: "Email me a link" }).click();
  await reauth.getByRole("button", { name: "I opened the link" }).click();
  await expect(reauth).toHaveCount(0);
  await expect(danger.getByRole("alert").filter({ hasText: "your only team" })).toBeVisible();
  await del.click();
  await expect(page).toHaveURL("/t/acme22/home");
  const named = { team: "acme22" };
  expect(bodies).toEqual([named, named, named]);
});

const preview = {
  team: "Acme",
  email: "me@example.com",
  role: "admin",
  invited_by: "Olive",
  expires_at: "2026-11-04T10:00:00Z",
};

test("invitation preview asks a signed-out visitor to sign in and come back", async ({ page }) => {
  await page.route("**/v1/invitations/tok", (route) => route.fulfill({ json: preview }));
  await page.route("**/auth/me", (route) => route.fulfill({ status: 401, json: { error: "unauthorized" } }));
  await page.goto("/invitations/tok");
  await expect(page.getByText("Olive invited me@example.com to join Acme as admin.")).toBeVisible();
  await expect(page.getByText("as me@example.com in this browser, and you come back here to join.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Log in", exact: true })).toHaveAttribute("href", "/login");
  await expect(page.getByRole("button", { name: /Join/ })).toHaveCount(0);
});

test("signing in after opening an invitation goes back to it, once", { tag: "@cross-browser" }, async ({ page }) => {
  await page.route("**/v1/invitations/tok", (route) => route.fulfill({ json: preview }));
  await page.route("**/auth/me", (route) => route.fulfill({ status: 401, json: { error: "unauthorized" } }));
  await page.goto("/invitations/tok");
  await expect(page.getByRole("link", { name: "sign up", exact: true })).toHaveAttribute("href", "/signup");
  // Every way in ends on the current team's home.
  await page.unroute("**/auth/me");
  await signedIn(page, "owner");
  await page.goto("/t/_/home");
  await expect(page).toHaveURL("/invitations/tok");
  await expect(page.getByRole("button", { name: "Join Acme" })).toBeVisible();
  await page.goto("/t/_/home");
  await expect(page).toHaveURL("/t/acme22/home");
});

test("an invitation to a team with no free seat says so, with no link to the team's billing", async ({ page }) => {
  await page.route("**/v1/invitations/tok", (route) =>
    route.request().method() === "POST" ? route.fulfill({ status: 402, json: { error: "plan_limit", limit: "members" } }) : route.fulfill({ json: preview }),
  );
  await page.route("**/auth/me", (route) => route.fulfill({ json: me("owner") }));
  await page.goto("/invitations/tok");
  await page.getByRole("button", { name: "Join Acme" }).click();
  const alert = page.getByRole("alert").filter({ hasText: "This team has no free seat. Ask its owner to upgrade." });
  await expect(alert).toBeVisible();
  await expect(alert.getByRole("link")).toHaveCount(0);
});

test("invitation accept joins the team", async ({ page }) => {
  await page.route("**/v1/invitations/tok", (route) =>
    route.request().method() === "POST" ? route.fulfill({ json: acme("admin") }) : route.fulfill({ json: preview }),
  );
  await page.route("**/auth/me", (route) => route.fulfill({ json: me("owner") }));
  await page.goto("/invitations/tok");
  await page.getByRole("button", { name: "Join Acme" }).click();
  await expect(page.getByText("You are in Acme as admin. It is now your current team.")).toBeFocused();
  await expect(page.getByRole("link", { name: "Open the app" })).toHaveAttribute("href", "/t/_/home");
});

test("invitation explains a wrong account, an expired link and a used one", async ({ page }) => {
  await page.route("**/auth/me", (route) => route.fulfill({ json: me("owner", { email: "other@example.com" }) }));
  await page.route("**/v1/invitations/tok", (route) => route.fulfill({ json: preview }));
  await page.goto("/invitations/tok");
  await expect(page.getByRole("alert").filter({ hasText: "signed in as other@example.com" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Join Acme" })).toHaveCount(0);

  await page.route("**/v1/invitations/gone", (route) => route.fulfill({ status: 404, json: { error: "not_found" } }));
  await page.goto("/invitations/gone");
  await expect(page.getByRole("alert").filter({ hasText: "expired, was already used" })).toBeVisible();

  await page.unrouteAll();
  await page.route("**/auth/me", (route) => route.fulfill({ json: me("owner") }));
  await page.route("**/v1/invitations/tok", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 404, json: { error: "not_found" } })
      : route.fulfill({ json: preview }),
  );
  await page.goto("/invitations/tok");
  await page.getByRole("button", { name: "Join Acme" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "expired, was already used" })).toBeVisible();
});

test("role change, removal and an admin invite ask to sign in again when brain needs it", async ({ page }) => {
  await signedIn(page, "owner");
  await page.route("**/v1/team/members/u-max", (route) => route.fulfill({ status: 403, json: { error: "reauth_required" } }));
  await page.route("**/v1/team/invitations", (route) =>
    route.request().method() === "POST" ? route.fulfill({ status: 403, json: { error: "reauth_required" } }) : route.fallback(),
  );
  await page.goto("/team/members");
  const reauth = page.getByRole("dialog", { name: "Confirm it's you" });
  const unconfirmed = "You did not confirm it is you, so nothing changed.";
  const cancel = async (why: string) => {
    await expect(reauth).toContainText(`Confirm it's you to ${why}.`);
    await reauth.getByRole("button", { name: "Cancel" }).click();
    await expect(reauth).toHaveCount(0);
  };

  await page.getByLabel("Role for Max", { exact: true }).selectOption("admin");
  await page.getByRole("button", { name: "Change role for Max" }).click();
  await cancel("change this person's role");
  await expect(page.getByRole("region", { name: "Members" }).getByRole("alert")).toContainText(unconfirmed);

  await page.getByRole("button", { name: "Remove Max" }).click();
  await page.getByRole("button", { name: "Yes, remove" }).click();
  await cancel("remove this person");
  const ask = page.getByRole("dialog", { name: "Remove member" });
  await expect(ask.getByRole("alert")).toContainText(unconfirmed);
  await ask.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Remove Max" })).toBeVisible();

  await page.getByRole("button", { name: "Add member" }).click();
  const dialog = page.getByRole("dialog", { name: "Add member" });
  await dialog.getByLabel("Email").fill("boss@example.com");
  await dialog.getByLabel("Role", { exact: true }).selectOption("admin");
  await dialog.getByRole("button", { name: "Send invitation" }).click();
  await cancel("invite an admin");
  await expect(dialog.getByRole("alert")).toContainText(unconfirmed);
});

test("the likes answer comments switch saves through the team update and reads the saved value back", async ({ page }) => {
  await signedIn(page, "owner");
  const saved: unknown[] = [];
  await page.route("**/v1/team", (route) => {
    if (route.request().method() !== "PATCH") return route.fallback();
    const body = route.request().postDataJSON();
    saved.push(body);
    return route.fulfill({ json: { ...acme("owner"), require_approval: false, likes_answer: body.likes_answer } });
  });
  await page.goto("/team/approvals");
  const answer = page.getByRole("checkbox", { name: /A like or reaction on our reply answers the comment it answers/ });
  // Off unless a team turned it on, and it says so, and that a like is not a reply.
  await expect(answer).not.toBeChecked();
  await expect(page.getByText("Off by default. A like is not a reply")).toBeVisible();
  await answer.click();
  await expect(page.getByText("A like on a reply we sent now answers the comment it answers.")).toBeVisible();
  await expect(answer).toBeChecked();
  expect(saved).toEqual([{ likes_answer: true }]);
  await answer.click();
  await expect(page.getByText("Only a reply answers a comment again.")).toBeVisible();
  await expect(answer).not.toBeChecked();
  expect(saved[1]).toEqual({ likes_answer: false });
});

test("the waiting-comments email is weekly until an owner picks another, and a member does not see it", async ({ page }) => {
  await signedIn(page, "owner");
  const saved: unknown[] = [];
  await page.route("**/v1/team", (route) => {
    if (route.request().method() !== "PATCH") return route.fallback();
    const body = route.request().postDataJSON();
    saved.push(body);
    return route.fulfill({ json: { ...acme("owner"), comment_digest: body.comment_digest } });
  });
  await page.goto("/team");
  const group = page.getByRole("group", { name: "How often to email about waiting comments" });
  await expect(group.getByRole("radio", { name: "Once a week (recommended)" })).toBeChecked();
  await group.getByRole("radio", { name: "Every day" }).click();
  await expect(page.getByText("You will get an email every day there is something waiting.")).toBeVisible();
  await expect(group.getByRole("radio", { name: "Every day" })).toBeChecked();
  await group.getByRole("radio", { name: "Never" }).click();
  await expect(page.getByText("You will get no emails about waiting comments.")).toBeVisible();
  expect(saved).toEqual([{ comment_digest: "daily" }, { comment_digest: "off" }]);

  const member = await page.context().newPage();
  await member.route("**/auth/me", (route) => route.fulfill({ json: me("member") }));
  await member.route("**/v1/team/members", (route) => route.fulfill({ json: members("member") }));
  await member.goto("/team");
  await expect(member.getByRole("heading", { name: "Name and address" })).toBeVisible();
  await expect(member.getByRole("group", { name: "How often to email about waiting comments" })).toHaveCount(0);
});

test("the sidebar counts switch is on until an owner turns it off, and a member does not see it", async ({ page }) => {
  await signedIn(page, "owner");
  const saved: unknown[] = [];
  await page.route("**/v1/team", (route) => {
    if (route.request().method() !== "PATCH") return route.fallback();
    const body = route.request().postDataJSON();
    saved.push(body);
    return route.fulfill({ json: { ...acme("owner"), nav_counts: body.nav_counts } });
  });
  await page.goto("/team");
  const counts = page.getByRole("checkbox", { name: "Show how many comments are waiting on Comments" });
  await expect(counts).toBeChecked();
  await counts.click();
  await expect(page.getByText("The sidebar shows no counts.")).toBeVisible();
  await expect(counts).not.toBeChecked();
  expect(saved).toEqual([{ nav_counts: false }]);
  await counts.click();
  await expect(page.getByText("The sidebar shows how many comments are waiting.")).toBeVisible();
  expect(saved[1]).toEqual({ nav_counts: true });

  const member = await page.context().newPage();
  await member.route("**/auth/me", (route) => route.fulfill({ json: me("member") }));
  await member.route("**/v1/team/members", (route) => route.fulfill({ json: members("member") }));
  await member.goto("/team");
  await expect(member.getByRole("heading", { name: "Name and address" })).toBeVisible();
  await expect(member.getByRole("checkbox", { name: /how many comments are waiting/ })).toHaveCount(0);
});

test("short links are off until the team turns them on, beside link tags", async ({ page }) => {
  await signedIn(page, "owner");
  const saved: unknown[] = [];
  await page.route("**/v1/team", (route) => {
    if (route.request().method() !== "PATCH") return route.fallback();
    const body = route.request().postDataJSON();
    saved.push(body);
    return route.fulfill({ json: { ...acme("owner"), short_links: body.short_links } });
  });
  await page.goto("/team/link-tags");
  const card = page.getByRole("region", { name: "Short links" });
  const on = card.getByRole("checkbox", { name: "Shorten the links in posts and count clicks" });
  await expect(on).not.toBeChecked();
  await expect(card).toContainText("each web link in it goes out as a socialreins.com/l/ link that leads to the same place");
  await expect(card).toContainText("without identifying anyone");
  // The link tags above are as they were.
  await expect(page.getByRole("checkbox", { name: /Tag the links in posts with UTM parameters/ })).not.toBeChecked();
  expect(saved).toEqual([]);
  await on.click();
  await expect(card.getByText("Links in posts you make from now on go out as short links when they publish. Posts already made or scheduled keep what they had.")).toBeVisible();
  await expect(on).toBeChecked();
  expect(saved).toEqual([{ short_links: true }]);
  await on.click();
  await expect(card.getByText("Short links are off for new posts. Posts already made or scheduled keep what they had.")).toBeVisible();
  await expect(on).not.toBeChecked();
  expect(saved[1]).toEqual({ short_links: false });
});

test("link tags are off until the team turns them on, and save as typed with the saved slugs read back", async ({ page }) => {
  await signedIn(page, "owner");
  const saved: unknown[] = [];
  await page.route("**/v1/team", (route) => {
    if (route.request().method() !== "PATCH") return route.fallback();
    const body = route.request().postDataJSON();
    saved.push(body);
    const { campaign, ...rest } = body.utm;
    return route.fulfill({ json: { ...acme("owner"), utm: { ...rest, campaign: campaign?.toLowerCase().replace(/\s+/g, "-") ?? null } } });
  });
  await page.goto("/team/link-tags");
  const on = page.getByRole("checkbox", { name: /Tag the links in posts with UTM parameters/ });
  await expect(on).not.toBeChecked();
  const save = page.getByRole("button", { name: "Save link tags" });
  await expect(save).toBeDisabled();
  await on.check();
  await page.getByLabel("Campaign").fill("Spring Launch");
  await save.click();
  await expect(page.getByText("Links in posts you make from now on will be tagged when they publish. Posts already made or scheduled keep what they had.")).toBeVisible();
  expect(saved).toEqual([{ utm: { on: true, source: null, medium: null, campaign: "Spring Launch" } }]);
  await expect(page.getByLabel("Campaign")).toHaveValue("spring-launch");
  // Text a tag cannot carry is caught before brain is asked.
  await page.getByLabel("Source").fill("???");
  await expect(page.getByText("Use letters or digits.")).toBeVisible();
  await expect(save).toBeDisabled();
});

test("each menu has its own tabs, each tab its own address, and Back goes to the tab before", { tag: "@cross-browser" }, async ({ page }) => {
  await signedIn(page, "owner");
  await page.goto("/team");
  // Team holds the team's own pages, Danger zone last; Accounts is not one of them.
  const tabs = page.getByRole("navigation", { name: "Team" });
  await expect(tabs.getByRole("link")).toHaveText(["General", "Members", "Google Drive", "Plans", "Danger zone"]);
  await expect(tabs.getByRole("link", { name: "General" })).toHaveAttribute("aria-current", "page");
  for (const [name, url] of [
    ["Members", "/t/acme22/team/members"],
    ["Plans", "/t/acme22/billing"],
    ["Danger zone", "/t/acme22/team/danger"],
  ]) {
    await tabs.getByRole("link", { name, exact: true }).click();
    await expect(page, name).toHaveURL(url);
    await expect(tabs.getByRole("link", { name, exact: true }), name).toHaveAttribute("aria-current", "page");
    await expect(tabs.locator("[aria-current]"), name).toHaveCount(1);
  }
  await page.goBack();
  await expect(page).toHaveURL("/t/acme22/billing");

  // Publishing rules, with its own tabs.
  await page.goto("/team/approvals");
  const rules = page.getByRole("navigation", { name: "Publishing rules" });
  await expect(rules.getByRole("link")).toHaveText(["Approvals", "Client review", "Link tags", "Labels", "Public pages", "Pause automations", "AI"]);
  for (const [name, url] of [
    ["Link tags", "/t/acme22/team/link-tags"],
    ["Public pages", "/t/acme22/team/public-pages"],
    ["Pause automations", "/t/acme22/team/automations"],
    ["Client review", "/t/acme22/review"],
    ["AI", "/t/acme22/ai"],
  ]) {
    await rules.getByRole("link", { name, exact: true }).click();
    await expect(page, name).toHaveURL(url);
    await expect(rules.getByRole("link", { name, exact: true }), name).toHaveAttribute("aria-current", "page");
    await expect(rules.locator("[aria-current]"), name).toHaveCount(1);
  }

  // Developers, with its own.
  await page.goto("/team/tokens");
  const developers = page.getByRole("navigation", { name: "Developers" });
  await expect(developers.getByRole("link")).toHaveText(["API tokens", "Webhooks", "Chat alerts"]);
  await developers.getByRole("link", { name: "Webhooks" }).click();
  await expect(page).toHaveURL("/t/acme22/team/webhooks");
  await expect(developers.getByRole("link", { name: "Webhooks" })).toHaveAttribute("aria-current", "page");
  await page.goBack();
  await expect(page).toHaveURL("/t/acme22/team/tokens");

  // One topic per tab: Members holds no team name, approvals or delete.
  await page.goto("/team/members");
  await expect(page.getByRole("region", { name: "Members" })).toBeVisible();
  await expect(page.getByLabel("Name", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Approvals" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Delete team" })).toHaveCount(0);
});

test("the Add member dialog closes on Escape and Cancel, and gives the focus back", async ({ page }) => {
  await signedIn(page, "owner");
  await page.goto("/team/members");
  const add = page.getByRole("button", { name: "Add member" });
  const dialog = page.getByRole("dialog", { name: "Add member" });
  await add.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(add).toBeFocused();
  await add.click();
  await dialog.getByLabel("Email").fill("half@example.com");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(add).toBeFocused();
  // Nothing typed before is kept for the next time.
  await add.click();
  await expect(dialog.getByLabel("Email")).toHaveValue("");
});

test("a member who opens a managers' tab by its address is told who can change it", async ({ page }) => {
  await signedIn(page, "member");
  for (const path of ["/team/approvals", "/team/link-tags", "/team/public-pages", "/team/automations"]) {
    await page.goto(path);
    await expect(page.getByText("Only team owners and admins can change this."), path).toBeVisible();
    await expect(page.getByRole("checkbox"), path).toHaveCount(0);
  }
  await page.goto("/team/danger");
  await expect(page.getByText("Only a team owner can delete the team.")).toBeVisible();
});

test("a menu's tabs scroll in a row on a 360 wide phone, without widening the page", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await signedIn(page, "owner");
  await page.goto("/team/automations");
  const tabs = page.getByRole("navigation", { name: "Publishing rules" });
  // The current tab is brought into view, though it is the sixth.
  await expect(tabs.getByRole("link", { name: "Pause automations" })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.goto("/team/members");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
