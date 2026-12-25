// What each social network has approved for the SocialReins Cloud apps, for the public /app-status page.
//
// This file is the one place to change when a network answers: edit that network's `state`, its
// `features` and `checked` date, and nothing else needs touching (tests/unit/app-status.test.ts holds the
// table to its rules: every network present, real dates, allowed states, honest counts).
//
// It is a plain data file with no imports, so a test or a script can read it. Each entry is written from
// the project's own records, never from a guess. `checked` is the date the status was last confirmed
// against them.

// How far a network's review of our app has gone.
export const approvalStates = ["full", "partial", "none", "not-needed"] as const;
export type ApprovalState = (typeof approvalStates)[number];

// The words on the badge. Three real states, and a fourth label for a network that reviews no app at all,
// so "approved" is never claimed where there was nothing to approve.
export const stateLabels: Record<ApprovalState, string> = {
  full: "Fully approved",
  partial: "Partly approved",
  none: "Not approved",
  "not-needed": "No approval needed",
};

// What the label means, shown once on the page.
export const stateMeanings: Record<ApprovalState, string> = {
  full: "The network has approved every permission SocialReins asks it for.",
  partial: "Some permissions are approved and others are still waiting or not yet requested.",
  none: "The network has not approved the app yet, so use is limited.",
  "not-needed": "The network does not review apps, so there is nothing to approve.",
};

// How one feature stands on one network.
export const featureStates = ["works", "limited", "built", "waiting", "planned", "unavailable"] as const;
export type FeatureState = (typeof featureStates)[number];

export const featureLabels: Record<FeatureState, string> = {
  works: "Works today",
  limited: "Works with limits",
  built: "Built, not tried live",
  waiting: "Waiting for approval",
  planned: "Not built yet",
  unavailable: "Not offered by the network",
};

export type Feature = { name: string; state: FeatureState; note: string };

export type AppStatusEntry = {
  // The network's id: its slug in lib/networks.ts, or its platform id for Mastodon and Telegram.
  slug: string;
  name: string;
  state: ApprovalState;
  // One or two plain sentences on where the network stands.
  summary: string;
  features: Feature[];
  // What SocialReins is waiting for, or what is still open on our side.
  waitingFor: string;
  // YYYY-MM-DD: the day this status was last confirmed against the project's records.
  checked: string;
};

export const appStatus: AppStatusEntry[] = [
  {
    slug: "facebook",
    name: "Facebook",
    state: "full",
    summary: "Meta's App Review answered on 2026-12-10 and approved every permission SocialReins asks for on Facebook Pages, and renewed the ones approved before.",
    features: [
      { name: "Publishing", state: "works", note: "Text, photos and Reels to a Page, and taking a post down again." },
      { name: "Comments", state: "works", note: "Read, reply to, hide and delete comments on a Page's posts." },
      { name: "Messages (DMs)", state: "works", note: "Page messages reach the Inbox and can be answered inside Meta's 24 hour window." },
      { name: "Likes and reactions", state: "works", note: "A Page can like a comment. Facebook has no way for an app to react to a comment in any other way. People's reactions to messages, also to your replies, show in the Inbox; that part is built and not yet seen with a real Facebook reaction." },
      { name: "Analytics", state: "works", note: "Likes, comments and shares of a post. Page insights are not requested, because nothing uses them yet." },
    ],
    waitingFor: "Nothing for what SocialReins asks for today. Replying to a message after 24 hours (Meta's Human Agent feature) was sent to App Review on 2026-12-22 and is not approved yet, so it stays off.",
    checked: "2026-12-22",
  },
  {
    slug: "instagram",
    name: "Instagram",
    state: "partial",
    summary: "Meta approved publishing, comments and messages for Instagram. Liking a comment needs one more permission, which Meta is reviewing.",
    features: [
      { name: "Publishing", state: "works", note: "Photos, Reels and carousels, and taking a post down again." },
      { name: "Comments", state: "works", note: "Read, reply to, hide and delete comments." },
      { name: "Messages (DMs)", state: "works", note: "Instagram direct messages reach the Inbox and can be answered." },
      {
        name: "Likes and reactions",
        state: "waiting",
        note: "Liking a comment needs the instagram_manage_engagement permission. Until Meta approves it, it works only for people with a role on our Meta app. People's reactions to messages, also to your replies, reach SocialReins and need no approval.",
      },
      { name: "Analytics", state: "works", note: "Likes and comments of a post." },
    ],
    waitingFor: "Meta's App Review, sent on 2026-12-22: instagram_manage_engagement for liking comments, and the Human Agent feature for replying after 24 hours.",
    checked: "2026-12-22",
  },
  {
    slug: "threads",
    name: "Threads",
    state: "partial",
    summary: "Meta approved publishing, reply threads and deleting posts on Threads. Reading replies and mentions, and post analytics, need permissions that are not approved yet.",
    features: [
      { name: "Publishing", state: "works", note: "Text, photos, videos and reply threads, and taking a post down again. From March 22, 2027 Meta allows only public profiles of people 18 or older." },
      {
        name: "Comments",
        state: "waiting",
        note: "Reading replies and mentions needs threads_read_replies and threads_manage_mentions. Until Meta approves them, they work only for people with a role on our Meta app.",
      },
      {
        name: "Analytics",
        state: "waiting",
        note: "Views, likes, replies, reposts, quotes and shares of a post are built. They need threads_manage_insights; until Meta approves it, they work only for people with a role on our Meta app who reconnect.",
      },
      { name: "Messages (DMs)", state: "unavailable", note: "Threads gives apps no messages." },
      { name: "Likes and reactions", state: "unavailable", note: "Threads gives apps no way to like, repost or follow." },
    ],
    waitingFor: "Meta's App Review, sent on 2026-12-22: threads_read_replies and threads_manage_mentions for the inbox. threads_manage_insights for post analytics goes in a later round.",
    checked: "2026-12-22",
  },
  {
    slug: "linkedin",
    name: "LinkedIn",
    state: "partial",
    summary:
      "LinkedIn's standard products, Share on LinkedIn and Sign In with LinkedIn, are in place for posting as a person. Comments and Pages need the Community Management API, which LinkedIn has not approved.",
    features: [
      { name: "Publishing", state: "built", note: "Text, images, a video or a PDF to a personal profile, with a first comment. Once LinkedIn approves the Community Management API, a separate LinkedIn Pages connect adds every Company Page the person administers and posts as those Pages. A real post has not been checked since the latest releases." },
      {
        name: "Comments",
        state: "waiting",
        note: "LinkedIn lets an app read comments only on a Page's posts, after it approves the Community Management API. A personal profile's comments are never readable. The Page connect, reader and reply are built and switched off until that approval. LinkedIn lets us keep a comment's text for two days and forbids automatic replies, so a person answers each one.",
      },
      { name: "Messages (DMs)", state: "unavailable", note: "LinkedIn gives apps no messages." },
      { name: "Likes and reactions", state: "waiting", note: "A person can like a comment as the Page. Built and switched off until the same approval. LinkedIn forbids doing it automatically." },
      { name: "Analytics", state: "built", note: "Reactions, comments, reshares and impressions of a post are built for Pages and tested against a mock. They need the Community Management API." },
    ],
    waitingFor: "LinkedIn's Community Management API: we applied on 2026-12-24 and wait for LinkedIn's answer.",
    checked: "2026-12-24",
  },
  {
    slug: "x",
    name: "X",
    state: "not-needed",
    summary: "X does not review apps. It charges for use instead, so every post and every read is paid, and an account's inbox stays off until its owner turns it on.",
    features: [
      { name: "Publishing", state: "works", note: "Posts and threads. X bills each one." },
      {
        name: "Comments",
        state: "built",
        note: "Mentions and replies are built and off by default. They have not been tried on real X yet: the app needs credits first and an account connected with the inbox scopes.",
      },
      { name: "Messages (DMs)", state: "built", note: "Built behind the same switch and the same wait." },
      { name: "Likes and reactions", state: "built", note: "Liking and hiding a reply is built behind the same switch and the same wait." },
      { name: "Analytics", state: "built", note: "Likes, replies, reposts, quotes and views of a post are built and switched off: X charges credits for each post read." },
    ],
    waitingFor: "Nothing from X. On our side, credits and a live pass with an account that allowed the inbox scopes are still to do before the inbox can be tried live.",
    checked: "2026-12-21",
  },
  {
    slug: "tiktok",
    name: "TikTok",
    state: "none",
    summary:
      "TikTok has not passed our Direct Post audit yet: its answer of 2026-12-23 asked for changes, and we are applying again. Until it passes, SocialReins can post only to an account set to private in TikTok, and every post stays private.",
    features: [
      { name: "Publishing", state: "limited", note: "Posts go out private only, to an account whose own privacy is set to private. Real users cannot yet sign in through our production app key." },
      { name: "Comments", state: "unavailable", note: "TikTok's posting API has no calls for comments." },
      { name: "Messages (DMs)", state: "unavailable", note: "TikTok gives apps no messages." },
      { name: "Analytics", state: "built", note: "Likes, comments, shares and views of a public video are built and tested against a mock. They need the Display API video.list scope after the audit." },
    ],
    waitingFor: "TikTok's Direct Post audit. An answer takes 2 to 4 weeks from when we apply.",
    checked: "2026-12-23",
  },
  {
    slug: "youtube",
    name: "YouTube",
    state: "none",
    summary:
      "Google has not yet verified the SocialReins app for the YouTube permissions it asks for. We are preparing the request. Until it is approved, Google shows a warning when you connect and allows 100 people in all.",
    features: [
      { name: "Publishing", state: "limited", note: "Video and Shorts uploads, private, unlisted or public. Google allows 100 uploads a day for the whole app." },
      {
        name: "Comments",
        state: "limited",
        note: "Comments on your videos and replies under them are in testing. Each reply costs 50 of the 10,000 quota units a day, so serving many people needs a quota extension from Google.",
      },
      { name: "Messages (DMs)", state: "unavailable", note: "YouTube has no messages." },
      { name: "Likes and reactions", state: "unavailable", note: "YouTube's API has no like for comments." },
      { name: "Analytics", state: "works", note: "Views, likes and comments of a video." },
    ],
    waitingFor: "Our request to Google to verify the YouTube permissions. Google says an answer can take 10 days. A larger daily quota needs a separate audit later.",
    checked: "2026-12-25",
  },
  {
    slug: "pinterest",
    name: "Pinterest",
    state: "none",
    summary:
      "Pinterest has not approved the SocialReins app. Our first request, for Trial access, is filled in and not sent yet, so nothing has been posted to the real Pinterest.",
    features: [
      { name: "Publishing", state: "built", note: "Pins and carousels are built and tested against a mock. Under Trial access every pin is visible only to the account that made it." },
      { name: "Comments and messages", state: "unavailable", note: "We found no comments or messages API for apps at Pinterest." },
      { name: "Analytics", state: "built", note: "Reactions, comments, saves and impressions of a pin are built and tested against a mock." },
    ],
    waitingFor: "Sending the Trial access request, which needs a person to pass Pinterest's check on its form, then Pinterest's answer, then a second request to make pins public.",
    checked: "2026-12-21",
  },
  {
    slug: "bluesky",
    name: "Bluesky",
    state: "not-needed",
    summary: "Bluesky does not review apps and charges nothing. You connect with your handle and an app password, and everything SocialReins does there is live.",
    features: [
      { name: "Publishing", state: "works", note: "Text, up to 4 images or one video, and threads." },
      { name: "Comments", state: "works", note: "Replies to your posts and mentions reach the Inbox, and a public reply can carry up to 4 images." },
      { name: "Messages (DMs)", state: "works", note: "Direct messages reach the Inbox and can be answered." },
      { name: "Likes and reactions", state: "works", note: "An automation can repost a comment." },
      { name: "Analytics", state: "works", note: "Likes, replies, reposts and quotes of a post." },
    ],
    waitingFor: "Nothing. Bluesky has no review.",
    checked: "2026-12-21",
  },
  {
    slug: "mastodon",
    name: "Mastodon",
    state: "not-needed",
    summary: "Mastodon does not review apps. SocialReins registers itself on your server when you connect, so there is nothing to approve.",
    features: [
      { name: "Publishing", state: "works", note: "Text, up to 4 images or one video, and taking a post down again." },
      { name: "Comments", state: "works", note: "Replies to your posts and mentions arrive in Comments, and you can reply. An automation can answer them in public too." },
      { name: "Messages (DMs)", state: "works", note: "Private mentions reach the Inbox. Answering them there is built and tested against a mock, not tried on a real server yet. Automations never answer them." },
      { name: "Analytics", state: "works", note: "Favourites, replies, boosts and quotes of a post, read from your server." },
    ],
    waitingFor: "Nothing. Tested on a real mastodon.social account on 2026-12-22.",
    checked: "2026-12-22",
  },
  {
    slug: "telegram",
    name: "Telegram",
    state: "not-needed",
    summary: "Telegram does not review apps. You make a bot with Telegram's BotFather, give SocialReins its token, and post to a channel or group the bot administers. Turning on its Inbox also reads messages to the bot, comments in the channel's linked group and replies or mentions in a group.",
    features: [
      { name: "Publishing", state: "built", note: "Text, a photo or video with a caption, and albums. Built and tested against a mock, and not yet tried on real Telegram." },
      {
        name: "Comments",
        state: "built",
        note: "Turn on Read this chat's inbox on the account: private messages to the bot arrive as DMs, and comments in the channel's linked group or replies and mentions in a group arrive on Comments. Replies go out as the bot. Built and tested against a mock Bot API, not yet on real Telegram.",
      },
      {
        name: "Likes and reactions",
        state: "built",
        note: "Emoji reactions the bot is allowed to set, and people's reactions are stored. The bot must be an administrator of the group. Built and tested against a mock Bot API, not yet on real Telegram.",
      },
      { name: "Analytics", state: "unavailable", note: "Telegram bots get no view counts or post analytics." },
    ],
    waitingFor: "Nothing from Telegram. On our side, a live test with a real bot, channel and second Telegram account is still to do.",
    checked: "2026-12-21",
  },
];

export type StateCounts = Record<ApprovalState, number>;

// How many networks sit in each state. Takes a list so a test can count a made-up one.
export function stateCounts(entries: readonly Pick<AppStatusEntry, "state">[] = appStatus): StateCounts {
  const counts: StateCounts = { full: 0, partial: 0, none: 0, "not-needed": 0 };
  for (const e of entries) counts[e.state] += 1;
  return counts;
}

// The line at the top of the page: "1 fully approved, 3 partly approved, 3 not approved, 4 need no approval."
// A state nobody is in is left out, so the line never says "0 fully approved".
export function summaryLine(counts: StateCounts = stateCounts()): string {
  const parts: string[] = [];
  if (counts.full) parts.push(`${counts.full} fully approved`);
  if (counts.partial) parts.push(`${counts.partial} partly approved`);
  if (counts.none) parts.push(`${counts.none} not approved`);
  if (counts["not-needed"]) parts.push(`${counts["not-needed"]} ${counts["not-needed"] === 1 ? "needs" : "need"} no approval`);
  return `${parts.join(", ")}.`;
}

// Whether /app-status is offered to search engines: in the sitemap and without a noindex, since 2026-12-23.
// tests/e2e/app-status.spec.ts follows this value.
export const appStatusIndexed = true;

// The page's entry for lib/seo.ts: its title, description and keywords, kept to the same rules as every public page.
export const appStatusPage = {
  path: "/app-status",
  title: "App status: which networks approved SocialReins",
  description: "Which social networks have approved the SocialReins Cloud apps: fully, partly or not yet, what works today and what we are waiting for.",
  keywords: ["socialreins app status", "social media app approval", "meta app review status"],
  priority: 0.5,
  changeFrequency: "weekly" as const,
};
