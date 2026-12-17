import { ADMINS_PATH, AI_PATH, DIAGNOSTICS_PATH, EMAIL_PATH, MONITORING_PATH, SERVER_PATH, SIGNUP_PATH, SITE_PATH, SOCIAL_APPS_PATH, STORAGE_PATH, groupOf, type AdminList, type ServerSettings, type SignupSettings, type SocialApp } from "@/lib/admin";

// The guide the backup step opens: this server serves its own docs.
export const OPERATE_PATH = "/docs/self-hosted/operate";
// The guide the social networks step opens: how to create the app of each network.
export const NETWORK_APPS_PATH = "/docs/self-hosted/apps";

// "Set up your server": what a new install still needs, one step each, shown to site admins on the admin home and as a banner
// in the app until the required ones are done. A later settings group (email, storage, AI, billing) adds its step here.
export type SetupStep = {
  id: string;
  title: string;
  // What it is for, in a sentence a non-technical person follows.
  text: string;
  done: boolean;
  href: string;
  // A required step that is not done and not skipped keeps the banner up; the others are only listed.
  required: boolean;
  // A step an admin may decide against, or that this install has no use for: the button marks it skipped for the whole server and it is
  // never counted again. `skipLabel` says why in the admin's own words ("I only use the log"); without one the button says "Skip".
  skippable?: boolean;
  skipLabel?: string;
  skipped?: boolean;
  // What the step's link says when it is not a settings page ("Read the guide"); the default is "Set up" or, once done, "Open".
  action?: string;
  // A guide that walks through the step, linked under its text.
  guide?: string;
};

// What the checklist reads besides the admin pages' own lists. Both are left out when brain would not say, so a failed read never
// nags: `accounts` is the number of connected accounts on the server, `signup` the sign-up rules (saved here, or still the environment's).
export type SetupFacts = { accounts?: number | null; signup?: SignupSettings | null };

// Skipped steps used to be kept in this browser only. brain keeps them now (`GET/PUT /v1/admin/setup`); this key is read once, on
// the first load after the update, so what an admin skipped is not asked again, and then it is removed.
export const SKIPPED_KEY = "sr-setup-skipped";

export function readSkipped(storage: Pick<Storage, "getItem"> | null | undefined): string[] {
  try {
    const v: unknown = JSON.parse(storage?.getItem(SKIPPED_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function forgetSkipped(storage: Pick<Storage, "removeItem"> | null | undefined) {
  try {
    storage?.removeItem(SKIPPED_KEY);
  } catch {
    // A browser that will not let it go: it is read again, and found already saved, next time.
  }
}

// Every id of both lists once, the first list's order first.
export const mergeSkipped = (a: string[], b: string[]) => [...new Set([...a, ...b])];

// Decided when the rules are saved here, or when the server's .env sets them (REGISTRATION_DISABLED or SIGNUP_DOMAINS, even to the default):
// production decides through the environment on purpose. A server where neither is true has not decided yet, which a self-hoster should hear.
function signupStep(signup: SignupSettings, skip: Pick<SetupStep, "skippable" | "skipLabel" | "skipped">): SetupStep {
  const envDecides = signup.source === "env" && signup.env_set === true;
  return {
    id: "signup",
    title: "Decide who can sign up",
    text: envDecides
      ? "Your server's .env decides this (REGISTRATION_DISABLED and SIGNUP_DOMAINS). To manage it here instead, open the page and save a choice."
      : "Choose whether anyone can create an account, only people you invite, or only certain email domains. Until you save a choice here, the server follows what its .env says (REGISTRATION_DISABLED and SIGNUP_DOMAINS).",
    done: signup.source === "saved" || envDecides,
    href: SIGNUP_PATH,
    required: true,
    ...skip,
  };
}

export function setupSteps(admins: AdminList, apps: SocialApp[], settings: ServerSettings, skipped: string[] = [], facts: SetupFacts = {}): SetupStep[] {
  // The fields every skippable step carries.
  const skip = (id: string, skipLabel?: string) => ({ skippable: true, skipLabel, skipped: skipped.includes(id) });
  return [
    {
      id: "admins",
      title: "Name who runs this server",
      text: "Until you name an admin, the first account on the server is the admin. Add your own email, and anyone who should help.",
      done: admins.notice !== "first_user",
      href: ADMINS_PATH,
      required: true,
    },
    // Left out when brain would not say what the rules are: this is a nudge, never a blocker.
    ...(facts.signup ? [signupStep(facts.signup, skip("signup", "My .env already decides this"))] : []),
    {
      id: "email",
      title: "Set up email",
      text: "So sign-in links and notices are emailed. Until then, sign-in links are only written to the server's log. A private trial that only uses the log can skip this.",
      done: groupOf(settings, "email")?.configured === true,
      href: EMAIL_PATH,
      required: true,
      ...skip("email", "I only use the log"),
    },
    {
      id: "apps",
      title: "Set up a social network",
      text: "Without an app for a network, nobody can connect an account on it. Create an app on each network you want and paste its credentials here: each network needs its own. This counts as done once any account is connected. Bluesky, Mastodon and Telegram need no app: if those are all you use, say so with the button.",
      done: apps.some((a) => a.configured) || (facts.accounts ?? 0) > 0,
      href: SOCIAL_APPS_PATH,
      required: true,
      guide: NETWORK_APPS_PATH,
      ...skip("apps", "I only use networks that need no app"),
    },
    {
      id: "storage",
      title: "Choose where media is kept",
      text: "Pictures and videos are kept on the server's disk by default. If your server loses its disk when it restarts, use a bucket (Cloudflare R2, Amazon S3).",
      done: groupOf(settings, "storage")?.provider === "bucket",
      href: STORAGE_PATH,
      required: false,
    },
    {
      id: "ai",
      title: "Set up AI",
      text: "For reply suggestions and automatic replies. Paste an Anthropic API key, or leave it and let each team bring its own.",
      done: groupOf(settings, "ai")?.configured === true,
      href: AI_PATH,
      required: false,
    },
    {
      id: "site",
      title: "Protect sign-up from bots",
      text: "Add Cloudflare Turnstile keys so sign-up and the contact form check that a person is there, and set where contact form messages go.",
      done: groupOf(settings, "site")?.configured === true,
      href: SITE_PATH,
      required: false,
    },
    {
      id: "server",
      title: "Terms, retention and upload size (optional)",
      text: "People are asked to accept Terms and a Privacy Policy when they sign up. Add the addresses of your own, or the hosted SocialReins texts are shown. Also how long inbox items are kept and the largest video a post may carry.",
      done: groupOf(settings, "server")?.configured === true,
      href: SERVER_PATH,
      required: false,
      ...skip("server"),
    },
    {
      id: "backup",
      title: "Back up your server",
      text: "A copy of the database, the media and your ENCRYPTION_KEY, kept somewhere else, and a restore you have tried. The guide has the commands. SocialReins cannot tell whether you do, so this stays optional.",
      done: false,
      href: OPERATE_PATH,
      required: false,
      action: "Read the guide",
      ...skip("backup", "I already back up"),
    },
    {
      id: "monitoring",
      title: "Error tracking (optional)",
      text: "Report crashes and server errors to your own Sentry project. Off by default: nothing is sent anywhere unless you set it up. Skip it if you do not want it.",
      done: groupOf(settings, "monitoring")?.configured === true,
      href: MONITORING_PATH,
      required: false,
      ...skip("monitoring"),
    },
    {
      id: "diagnostics",
      title: "Check your setup",
      text: "Run the server's own checks: the database, background jobs, email, media storage, your public addresses, whether webhooks can reach you, the clock and the newest backup. Each one says what to fix. Worth doing once after setup and again after any change.",
      done: false,
      href: DIAGNOSTICS_PATH,
      required: false,
      action: "Run the checks",
      ...skip("diagnostics", "I have checked"),
    },
  ];
}

// The required steps still to do: what the banner counts. A step the admin skipped is not left.
export const setupLeft = (steps: SetupStep[]) => steps.filter((s) => s.required && !s.done && !s.skipped);
