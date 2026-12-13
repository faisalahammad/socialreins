import { ADMINS_PATH, AI_PATH, EMAIL_PATH, SITE_PATH, SOCIAL_APPS_PATH, STORAGE_PATH, groupOf, type AdminList, type ServerSettings, type SocialApp } from "@/lib/admin";

// "Set up your server": what a new install still needs, one step each, shown to site admins on the admin home and as a banner
// in the app until the required ones are done. A later settings group (email, storage, AI, billing) adds its step here.
export type SetupStep = {
  id: string;
  title: string;
  // What it is for, in a sentence a non-technical person follows.
  text: string;
  done: boolean;
  href: string;
  // A required step that is not done keeps the banner up; the others are only listed.
  required: boolean;
};

export function setupSteps(admins: AdminList, apps: SocialApp[], settings: ServerSettings): SetupStep[] {
  return [
    {
      id: "admins",
      title: "Name who runs this server",
      text: "Until you name an admin, the first account on the server is the admin. Add your own email, and anyone who should help.",
      done: admins.notice !== "first_user",
      href: ADMINS_PATH,
      required: true,
    },
    {
      id: "email",
      title: "Set up email",
      text: "So sign-in links and notices are emailed. Until then, sign-in links are only written to the server's log.",
      done: groupOf(settings, "email")?.configured === true,
      href: EMAIL_PATH,
      required: true,
    },
    {
      id: "apps",
      title: "Set up a social network",
      text: "To connect a social account, create an app on that network and paste its credentials. Each network needs its own app.",
      done: apps.some((a) => a.configured),
      href: SOCIAL_APPS_PATH,
      required: true,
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
  ];
}

// The required steps still to do: what the banner counts.
export const setupLeft = (steps: SetupStep[]) => steps.filter((s) => s.required && !s.done);
