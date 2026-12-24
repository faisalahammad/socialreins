// The public /changelog: what changed in SocialReins, newest first. Each entry is a thing a person using or
// hosting it can see, written plainly. Facts come from the project's own status notes and decisions; an entry
// says "in testing" wherever the status notes do, and nothing here is a promise about what comes next.
export type Change = {
  // The day it went live on socialreins.com, as YYYY-MM-DD.
  date: string;
  title: string;
  body: string;
  // An internal page that explains it, when there is one.
  link?: { href: string; label: string };
};

export const changes: Change[] = [
  {
    date: "2026-12-24",
    title: "Version 0.6.4, a faster inbox that misses less",
    body: "A click on a button in one of your Facebook or Instagram messages now reaches the inbox and can start an automation, and a reaction to your own reply shows under it. X, Telegram, Bluesky and YouTube have fixes for messages that were skipped or matched to the wrong post. Message pages open about three times faster on a big inbox. On a phone the calendar starts at today, and many accounts to reconnect no longer fill the screen. The admin console asks before a removal that would delete inbox items or change charging. If you host SocialReins yourself with your own Meta app, switch on the new webhook fields after you update: the guide lists them. LinkedIn Company Pages connect through a second LinkedIn app, which stays off until LinkedIn approves it and has not been tried on real accounts. Take a backup first, because updates only move the database forward. No setting in .env has to change.",
    link: { href: "/docs/self-hosted/operate", label: "Back up and update" },
  },
  {
    date: "2026-12-24",
    title: "Version 0.6.3, no more double posts after an unclear answer",
    body: "If you host SocialReins yourself, update now. When a network answered with an error in the middle of publishing, a post that may have gone out was marked as failed, and Retry could post it twice. It now says that it may have posted, and offers no Retry. Inbox replies work the same way. An update no longer cuts off an automation, a broadcast or a newsletter while it is being sent. A security fix: a team that lost its role on a Facebook Page could keep receiving the Page's messages while another team on the same server had it connected. Smaller fixes: YouTube replies share one daily limit so uploads keep working, one team's slow webhook no longer holds up the others, and text you take back leaves link previews within 5 minutes. No setting in .env has to change.",
    link: { href: "/docs/self-hosted/operate", label: "Back up and update" },
  },
  {
    date: "2026-12-24",
    title: "Version 0.6.2, security fixes",
    body: "If you host SocialReins yourself, update now. A security review found two serious problems, and both are fixed. A file made to look like a picture could open as a web page on the server's own address, and a dishonest Mastodon server could get somebody's Mastodon account connected to a stranger's team. Smaller fixes: the page that connects an AI app shows the address that gets access, a client review link made with an API token ends when the person who made that token leaves the team, people who left a team no longer get mail about its posts, and error reports leave out private links. Connected accounts keep working, and no setting has to change. The review read the code; it cannot tell whether anyone used these problems.",
    link: { href: "/docs/self-hosted/operate", label: "Back up and update" },
  },
  {
    date: "2026-12-23",
    title: "Version 0.6.1, the emailed sign-in button works in Chrome, and safer retries",
    body: "If you host SocialReins yourself with the app and the server on two addresses, update: in version 0.6.0 the Sign in button behind an emailed link does nothing in Chrome. Publishing recovers better: when a network drops the call before a post is made, it is tried once more by itself, and when nobody can tell whether a post went out, SocialReins looks at the account first instead of risking it twice. Private messages on Mastodon reach the Inbox and are answered in private. The composer plays the video you attached, checks its length against what your TikTok account may post, and the post page shows a still of it. Pinterest posts have stats; LinkedIn, TikTok and X can have them once the server's admin switches them on, and none of the four is tried on a real account yet. A link in bio page can be reported, and an admin can take one down or switch off all short links of a team. Billing is a switch in the admin console that works without a restart.",
    link: { href: "/docs/self-hosted/operate", label: "Back up and update" },
  },
  {
    date: "2026-12-22",
    title: "Version 0.6.0, Mastodon in full, client review passwords and a setup check for self-hosters",
    body: "Mastodon now has post stats, replies and mentions in Comments, and automations that answer in public. Client review links can have a password, end when the person who made them leaves the team, and tell you by email or chat when a client answers. Automations can send link buttons in a direct message and assign a conversation to a teammate, and automatic AI replies follow your team's own instructions and rules. AI assistants can read and retry a group of posts, and they connect by signing in: an address with a token in it no longer works, so connect again if you used one. Single-key shortcuts can be changed in your profile. If you host SocialReins yourself, the admin console has a Check my setup page, a list of failed posts across all teams, and a Server page for terms, retention and storage. The server refuses to start on the wrong encryption key instead of breaking your accounts, and it starts on an IP address. LinkedIn company Pages and Google Drive for media are built but have not been tried on real accounts. Everyone signs in again once after the update on an https address. Take a backup first, because updates only move the database forward.",
    link: { href: "/docs/self-hosted/operate", label: "Back up and update" },
  },
  {
    date: "2026-12-15",
    title: "Version 0.5.0, everything is set in the admin console, and it is easier to host",
    body: "Under the hood the server is rebuilt in the Laravel style, and nothing you use changes because of it. The admin console now has a page for every setting, including optional error tracking with Sentry, which is off until you save a key. Saved secrets show only their last four characters, and email is optional: the server starts without it and tells you what is missing. The Facebook inbox says why a chat that began as a comment has no reaction bar. Undo answered comments with Z or Cmd+Z, the sidebar links to the admin console and the home page, and there is a public app status page. Hosting yourself is simpler: scripts/init.sh writes your settings file with a generated password and key, uploads live in a media volume, and a new Operate guide covers backups, restores, updates and logs. If you run v0.4.1 yourself, copy your uploaded pictures out before you update, because that release kept them inside the container: the guide has the two commands. Updates only move the database forward, so take a backup first.",
    link: { href: "/docs/self-hosted/operate", label: "Back up and update" },
  },
  {
    date: "2026-12-13",
    title: "Version 0.4.1, set up your server from the admin console",
    body: "Media storage (an S3 or R2 bucket, or the disk, with a test button), the server's AI key and daily limit, billing (Stripe keys, prices and the on switch) and spam protection (Turnstile) now have their own pages in the admin console, next to Social apps, Email and Admins. A saved value beats the environment variable and secrets are never shown again. Email and AI apply at once; storage, billing and spam protection apply after a restart, and the page says so. When something is not set up, an admin is sent to the right page and everyone else is told to ask the administrator of the server. These were tested against test servers and fakes, not yet against live R2, Stripe, Turnstile or Anthropic accounts.",
    link: { href: "/docs/self-hosted", label: "Install it yourself" },
  },
  {
    date: "2026-12-13",
    title: "Version 0.4.0, brain runs on Laravel Rust",
    body: "The API now runs on the Laravel Rust router: every route is served by it, and the old router is gone. Behaviour and the API are unchanged, and the request tests run through the same router the server runs. Self-hosting is easier too: a new admin console has a Set up your server checklist with pages for Social apps (paste each network's app ID and secret, no redeploy), Email (with a test mail) and Admins, and the owner's email counts as an admin from the first start. The Railway template makes it clear that you create your own app on each network first. Security fixes: a sign-in link can no longer switch the account a browser is signed in as, accepting an invitation no longer races a demotion, error reports keep tokens out of request paths, and the brain proxy forwards only published paths. Real accounts on each network have not been re-tested since the move.",
    link: { href: "/docs/self-hosted", label: "Install it yourself" },
  },
  {
    date: "2026-12-11",
    title: "Version 0.3.0",
    body: "The MCP server takes the API token in the address, kept out of the log. A Telegram inbox with replies and reactions. Mastodon: connect an account on any server and publish to it. Automations take 30 connected accounts. A private install can switch off the terms step. Error tracking with Sentry when you set a key. The API listens on IPv6 as well, and the web app can serve brain on one address, which is what makes the Railway template work on its default address.",
    link: { href: "/docs/self-hosted", label: "Install it yourself" },
  },
  {
    date: "2026-12-09",
    title: "Version 0.2.0, the first published release",
    body: "Self-hosters now have a numbered release to pin: v0.2.0 of the main repository and v0.2.0 of the API are published together as GitHub releases. The install guide now starts a new install with Sign up, because a new install has no account to sign in to.",
    link: { href: "/docs/self-hosted", label: "Install it yourself" },
  },
  {
    date: "2026-12-08",
    title: "Replies are sent in the background, once",
    body: "A reply to a comment or mention is saved first and sent behind it, never twice. A failed one comes back with its text kept. The next comment opens as soon as you reply. A Facebook or Instagram comment that Meta no longer has is flagged, and you choose to keep it as deleted.",
  },
  {
    date: "2026-12-08",
    title: "Reply languages",
    body: "AI reply suggestions are in English until a team picks a primary language and up to five more. A reply is then in the commenter's language when it is one of those, and in the primary one when it is not.",
    link: { href: "/docs/self-hosted/ai", label: "AI setup" },
  },
  {
    date: "2026-12-08",
    title: "AI replies learn from your team's replies",
    body: "Off by default. A team can switch on a learning run, weekly or daily depending on its plan, that writes short plain lines from the replies it typed or edited. Each line can be edited, pinned, deleted or made a rule, and the lines are used for that team only. Not yet tried against a real AI model.",
  },
  {
    date: "2026-12-08",
    title: "A disconnected account keeps its history for 30 days",
    body: "If you disconnect an account and connect the same one to the same team within 30 days, its inbox history comes back. After 30 days it is deleted.",
  },
  {
    date: "2026-12-08",
    title: "API and MCP documentation",
    body: "New pages for the REST API (tokens, scopes, creating and checking a post, idempotency, errors) and for the MCP server (sign-in and setup for Claude, ChatGPT, Cursor and VS Code, and the tools it offers).",
    link: { href: "/docs/api", label: "REST API" },
  },
  {
    date: "2026-12-07",
    title: "Short links with click counts",
    body: "Off by default, switched on per team. Links in a post go out as short links, and clicks are counted by link and day with nothing about the visitor. Counts show on the post, in analytics and in the CSV.",
  },
  {
    date: "2026-12-07",
    title: "Reply instructions and rules for AI suggestions",
    body: "A team writes free-text instructions and short rules for AI replies, and can set different ones for each set of accounts. The AI page can show the full prompt it sends.",
    link: { href: "/features", label: "Features" },
  },
  {
    date: "2026-12-07",
    title: "Analytics export",
    body: "Download the analytics report as a CSV, or print it or save it as a PDF.",
  },
  {
    date: "2026-12-05",
    title: "MCP sign-in with OAuth",
    body: "Claude, ChatGPT, Cursor and other MCP clients connect to a SocialReins server with only its address and a sign-in, with no token to copy.",
    link: { href: "/docs/mcp", label: "MCP server" },
  },
  {
    date: "2026-12-05",
    title: "A deploy waits for posts in progress",
    body: "An update of the API waits for uploads that are still going before it stops, so a deploy does not cut a post that was being published.",
  },
  {
    date: "2026-12-04",
    title: "Client review link",
    body: "Pick drafts or scheduled posts and send a link. A client with no account reads each one and approves it or asks for changes with a comment.",
    link: { href: "/guides/social-media-approval-workflow", label: "Approval workflow" },
  },
  {
    date: "2026-12-04",
    title: "Best time to post, post labels and Instagram trial Reels",
    body: "The schedule picker suggests days and hours from your own past posts. Posts can carry coloured labels that filter the list, the calendar and analytics. Instagram posts have a trial Reel setting.",
  },
  {
    date: "2026-12-03",
    title: "Chat alerts and UTM tags",
    body: "A team can send alerts to a Slack or Discord channel through an incoming webhook: a failed post, an account to reconnect, an approval and a daily count of comments waiting for an answer. A team template can also add UTM tags to the links in its posts.",
  },
];

export const lastChange = changes[0]!.date;
