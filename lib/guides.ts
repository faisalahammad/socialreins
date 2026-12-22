// The public /guides pages: practical articles for the people who run social accounts, not feature lists.
// Facts about SocialReins follow lib/features.ts, lib/compare.ts and components/docs.tsx; change them together.
// No statistics, customer counts or quotes: a number here comes from the product's own code or docs.
export type Faq = { question: string; answer: string };

export type Guide = {
  slug: string;
  // The page heading and the share title. Unique across the guides (tests/unit/guides.test.ts).
  title: string;
  // For search results: 110 to 160 characters (tests/e2e/seo.spec.ts).
  description: string;
  // Search terms, kept short and honest: things the article actually covers.
  keywords: string[];
  // One or two sentences under the heading and on the index card.
  intro: string;
  // The day the guide first went live. Never changes; it is the Article datePublished.
  published: string;
  // The day the content last changed, so the page and the feed can show it and sort by it. Change it with the text.
  updated: string;
  // Two other guides, shown at the end; the article also links to product pages in its own text.
  related: string[];
  faq: Faq[];
};

export const author = "The SocialReins team";

export const guides: Guide[] = [
  {
    slug: "schedule-post-to-several-networks",
    title: "Post to several social networks at once",
    description:
      "The steps to schedule one post to several social networks in SocialReins, with a separate caption and media for each, and the limits to plan for.",
    keywords: ["schedule a post to multiple networks", "cross-posting social media", "social media scheduler", "per-network captions"],
    intro:
      "One post goes to several of the nine networks SocialReins supports (Facebook, Instagram, Threads, LinkedIn, Bluesky, X, TikTok, YouTube and Pinterest) at once, and each can get its own text and media. This is the core flow, with the limits to plan for.",
    published: "2026-11-28",
    updated: "2026-12-04",
    related: ["posting-cadence-small-team", "social-media-approval-workflow"],
    faq: [
      {
        question: "Can each network have its own caption and media?",
        answer:
          "Yes. With two or more networks ticked, each has its own tab where the text and the images or video can differ. The post stays one post in Posts, the calendar and analytics.",
      },
      {
        question: "Why did a scheduled post fail on one network only?",
        answer:
          "Each account gets its own result. When a network refuses a post, the post page shows that account's failure and the reason, while the other accounts keep their own state. Missing media is a common cause, because some networks will not take a post without it.",
      },
      {
        question: "Can I schedule a TikTok post in advance?",
        answer:
          "You can put a TikTok post in the composer and give it a time, but TikTok asks a person to confirm each post, so it is never posted from a CSV file and it cannot repeat. Keep TikTok for a moment when you can confirm it.",
      },
    ],
  },
  {
    slug: "social-media-approval-workflow",
    title: "Self-hosted approvals before team posts go live",
    description:
      "How to run a post approval workflow in SocialReins: the roles, the switch under Publishing rules, what a reviewer sees, and a rhythm that keeps work moving.",
    keywords: ["social media approval workflow", "post approvals", "content review process", "small marketing team"],
    intro:
      "SocialReins is a self-hosted, open-source scheduler that can hold a team member's post for review: it stays unpublished until an owner or admin approves it or asks for changes. Here is how the switch, the badges and the review work, and how to keep it from becoming a bottleneck.",
    published: "2026-11-28",
    updated: "2026-12-04",
    related: ["schedule-post-to-several-networks", "posting-cadence-small-team"],
    faq: [
      {
        question: "Do owners and admins need approval for their own posts?",
        answer: "No. Approvals apply to members' posts. An owner or admin approves or requests changes, and their own posts go out as before.",
      },
      {
        question: "What does the author see after a rejection?",
        answer:
          "The post shows Changes requested with the reviewer's note. The author can edit the post and schedule it again, and the note stays with the post so the team can read it later.",
      },
      {
        question: "How long can the note be?",
        answer: "500 characters. That is enough for one or two concrete changes, which is usually more useful than a long list.",
      },
    ],
  },
  {
    slug: "self-hosting-a-social-media-scheduler",
    title: "Self-hosted social media scheduler setup",
    description:
      "What self-hosting a social media scheduler takes: Docker, Postgres, media storage, network apps, TLS, mail, backups, and the work that stays yours.",
    keywords: ["self-hosted social media scheduler", "open source social media tool", "Docker Compose", "social media server"],
    intro:
      "SocialReins is an open-source social media scheduler you run on your own server, free, as three containers with Docker: Postgres, brain (the API) and web. This guide covers what you need, what you must register, what to back up, and what nobody will do for you.",
    published: "2026-11-28",
    updated: "2026-12-04",
    related: ["open-source-vs-hosted-social-media-tools", "social-inbox-automations"],
    faq: [
      {
        question: "What do I need to run it?",
        answer:
          "A machine with Docker and Docker Compose, a Postgres database (the Compose file runs one), and somewhere for uploaded media: a directory on local disk or an S3-compatible bucket. A public install also needs a domain, a reverse proxy and TLS.",
      },
      {
        question: "Do I have to create an app for every network?",
        answer:
          "For Facebook Pages, Instagram, Threads, LinkedIn, X, TikTok, YouTube and Pinterest, yes: your own developer app, its keys pasted in the admin console (Settings, Social apps) or set in .env, and its redirect address registered with the network. Bluesky, Mastodon and Telegram need no app of yours: Bluesky takes an app password for the account, Mastodon your server and Telegram a bot of your own. Without an app, nobody can connect an account on the other networks.",
      },
      {
        question: "What must I back up?",
        answer:
          "The Postgres database and ENCRYPTION_KEY. The key decrypts the connected accounts' tokens, so a database restored without it means reconnecting every account. Keep the two together and test a restore.",
      },
    ],
  },
  {
    slug: "x-inbox-cost",
    title: "What an X inbox costs to run",
    description:
      "What X charges for each post, user and DM your app reads, how SocialReins counts it against a monthly budget for each account, and what stops reading.",
    keywords: ["X API pricing", "X inbox cost", "read mentions on X", "X API budget"],
    intro:
      "X bills an app for every post, user and message it reads. This guide shows the rates, how SocialReins counts them against a monthly budget for each account, and what happens when the budget runs out.",
    published: "2026-12-09",
    updated: "2026-12-09",
    related: ["social-inbox-automations", "self-hosting-a-social-media-scheduler"],
    faq: [
      {
        question: "Is the X inbox on by default?",
        answer:
          "No. It is off for every account until a team turns it on in the account's settings, and it is still in testing. Publishing to X does not depend on it.",
      },
      {
        question: "What happens when the monthly budget is used up?",
        answer:
          "Reading for that account stops and the settings say so. It starts again on the 1st of the next month (UTC), or as soon as you raise the budget. Replies a person writes by hand are not blocked by the budget.",
      },
      {
        question: "Can the budget be exceeded?",
        answer:
          "SocialReins counts every post, user and DM event X returns, at the rates on X's pricing page, and stops at the budget. X's own bill is the final word, and the counting has not yet been compared with a live X bill, so leave some room.",
      },
    ],
  },
  {
    slug: "social-media-mcp-server",
    title: "Run your social media from Claude or Cursor",
    description:
      "Connect Claude, ChatGPT or Cursor to SocialReins over MCP: sign in once, then schedule, check and review posts by asking. What it can and cannot do.",
    keywords: ["social media MCP server", "MCP for social media", "schedule posts with Claude", "open source social media MCP"],
    intro:
      "SocialReins has a built-in MCP server, so an AI assistant can list your accounts, check a post against each network and schedule it. This guide shows how to connect one, what to ask, and how to keep it on a short lead.",
    published: "2026-12-09",
    updated: "2026-12-09",
    related: ["self-hosting-a-social-media-scheduler", "social-media-approval-workflow"],
    faq: [
      {
        question: "Does the assistant need my network passwords?",
        answer:
          "No. It never sees them. It gets an API token for one SocialReins team, named after the assistant, and SocialReins posts through the accounts you already connected. You can see and revoke the token on the API tokens tab of Team.",
      },
      {
        question: "Can I let it look without letting it change anything?",
        answer:
          "Yes. Choose Read only when you allow it. It can list and get things, and it can check a post with validate_only, which creates nothing. Every other write is refused.",
      },
      {
        question: "Is the MCP server on my own install too?",
        answer:
          "Yes. It is part of the same API: your BRAIN_URL followed by /mcp. There is nothing extra to run. SocialReins Cloud is by invitation, so the self-hosted address is the one most people use today.",
      },
    ],
  },
  {
    slug: "answering-social-comments-at-scale",
    title: "Answer hundreds of comments, lose none",
    description:
      "How a small team keeps up with comments across networks: one list, filters, assignment, saved replies, a reply queue and what to leave to automation.",
    keywords: ["unified social inbox", "answer social media comments", "social media comment management", "reply to comments faster"],
    intro:
      "When comments arrive on five networks, the risk is not typing too slowly. It is losing track of who has been answered. This guide shows how SocialReins keeps one list, what its reply queue guarantees, and where a person should still write the answer.",
    published: "2026-12-09",
    updated: "2026-12-09",
    related: ["social-inbox-automations", "x-inbox-cost"],
    faq: [
      {
        question: "Which networks send comments today?",
        answer:
          "Bluesky, Facebook Pages and Instagram work end to end. Threads, X and YouTube are in testing, and LinkedIn is built but off until LinkedIn approves the app. X only returns posts that mention the account, and TikTok and Pinterest send nothing.",
      },
      {
        question: "Can a reply be sent twice?",
        answer:
          "No. A reply is saved first and sent in the background, once. If a send fails, the reply comes back with its text kept so nothing has to be retyped.",
      },
      {
        question: "Does the AI answer for me?",
        answer:
          "It suggests a draft. A person reads it, edits it and sends it. Automations answer on their own only for the keywords and rules you set, and only where the network allows it.",
      },
    ],
  },
  {
    slug: "utm-tags-and-short-links-for-social-posts",
    title: "UTM tags and short links for social posts",
    description:
      "Tag the links in your posts with UTM parameters and count clicks with short links in SocialReins: what each does, what is left alone and what they cannot say.",
    keywords: ["UTM tags for social media posts", "social media link tracking", "short links with click counts", "UTM source by network"],
    intro:
      "Two separate switches help you see which post sent a visitor: UTM tags, which your analytics tool reads, and short links, which SocialReins counts itself. Both are off by default. This guide shows what each does and what it cannot tell you.",
    published: "2026-12-09",
    updated: "2026-12-09",
    related: ["schedule-post-to-several-networks", "slashing-time-per-network"],
    faq: [
      {
        question: "Are UTM tags added to posts I already scheduled?",
        answer:
          "No. A post keeps the setting it was made with, so a team turning tags on never changes posts that are already made or scheduled. Tags are added when a post publishes.",
      },
      {
        question: "Which links are left alone?",
        answer:
          "A link that already has a utm_ parameter, a link that is already shortened by another service, links that are not http or https, and your text around the link. A post that would go over its network's length limit with the tags goes out untagged.",
      },
      {
        question: "Will SocialReins clicks match my analytics tool?",
        answer:
          "Not exactly. SocialReins counts clicks on its own short links, per link and day, and does not count crawlers or link previews. An analytics tool counts visits on your site. Treat the two as different measurements of the same post.",
      },
    ],
  },
  {
    slug: "social-inbox-automations",
    title: "Social inbox and automations for teams",
    description:
      "What a small team can automate in SocialReins: inbox triggers and actions, what each network allows, and where a person still has to answer.",
    keywords: ["social media automations", "comment to DM", "social inbox", "automation triggers"],
    intro:
      "Automations answer comments and DMs while you are busy. This guide covers the triggers and actions that exist, the limits each network sets, and where a person still has to step in.",
    published: "2026-11-28",
    updated: "2026-12-02",
    related: ["social-media-approval-workflow", "self-hosting-a-social-media-scheduler"],
    faq: [
      {
        question: "Which network do automations work on today?",
        answer:
          "Bluesky, Facebook Pages and Instagram work end to end. Mastodon, Threads, X and YouTube are in testing, within the limits in this guide. LinkedIn is built and switched off until LinkedIn approves the app, and Pinterest has no inbox or automations.",
      },
      {
        question: "Can an automation answer the same person twice?",
        answer:
          "Each comment or message is acted on once, and you choose whether an automation answers each person once or every time they comment. A cool-down, a daily limit and the pause switch under Publishing rules keep one conversation from running away.",
      },
      {
        question: "What happens when a network refuses a DM?",
        answer:
          "The run log keeps the reason. If you set a fallback public reply, it answers where the network allows one. A send that was refused for rate limiting is tried again; any other failure is final, so nobody gets the same message twice.",
      },
    ],
  },
  {
    slug: "open-source-vs-hosted-social-media-tools",
    title: "Open source or hosted social media tools",
    description:
      "How to choose between an open-source social media tool and a hosted one: control, cost, maintenance, network apps, and the questions that decide it.",
    keywords: ["open source social media tool", "hosted social media scheduler", "self-hosted vs SaaS", "social media tool comparison"],
    intro:
      "Both kinds of tool can publish a post. The choice is really about who runs the servers, who owns the network apps, and what you want to spend your time on.",
    published: "2026-11-28",
    updated: "2026-12-08",
    related: ["self-hosting-a-social-media-scheduler", "posting-cadence-small-team"],
    faq: [
      {
        question: "Is open source always cheaper?",
        answer:
          "No. Self-hosting has no licence fee, but you pay for the server, your time and the network apps. A hosted plan has a price you can set against that work. Which is cheaper depends on what your team is good at and how much control you need.",
      },
      {
        question: "Can I move from a hosted tool to a self-hosted one?",
        answer:
          "Your posts and media are yours, but every tool exports different things and some export very little. Check what you can export before you switch, and move a small set of accounts first.",
      },
      {
        question: "Where can I see the differences tool by tool?",
        answer:
          "The compare pages put SocialReins next to each tool on networks, open source, API, inbox, automations, analytics and price, with the date each tool's own site was read.",
      },
    ],
  },
  {
    slug: "posting-cadence-small-team",
    title: "A posting cadence for a team of 1 to 5",
    description:
      "A practical posting rhythm for one to five people: how many posts, which networks, how to batch and review, with opinion clearly marked as opinion.",
    keywords: ["social media posting schedule", "small team social media", "content calendar", "posting frequency"],
    intro:
      "There is no universal right number of posts. This is a practical starting rhythm for a small team, with the opinion parts labelled.",
    published: "2026-11-28",
    updated: "2026-12-02",
    related: ["schedule-post-to-several-networks", "social-media-approval-workflow"],
    faq: [
      {
        question: "How many posts should a small team publish a week?",
        answer:
          "There is no number that fits every account. Our opinion: start with one post on each working day on one or two networks, keep it for a month, and add a network only when the first one is easy to fill.",
      },
      {
        question: "Is it bad to post the same text everywhere?",
        answer:
          "It is not bad, but it wastes the format. A 300-character Bluesky post, a 500-character Threads post and a YouTube title are different jobs. The per-network tabs exist so one post can fit each.",
      },
      {
        question: "How do we keep going when someone is away?",
        answer:
          "Plan a week ahead with the queue, keep captions and media in the library, and let an owner or admin approve the week before it goes out. A cadence that needs one person every day is fragile.",
      },
    ],
  },
  {
    slug: "slashing-time-per-network",
    title: "Less time per network on many accounts",
    description:
      "How one small team runs many social accounts in SocialReins: one post to several networks, per-network text and media, the queue, approvals and the limits.",
    keywords: ["manage multiple social media accounts", "cross-posting workflow", "social media queue", "small social team"],
    intro:
      "More accounts do not have to mean more people. Most of the saving comes from doing one piece of work once, and the rest comes from knowing where a network will still ask for a person.",
    published: "2026-11-29",
    updated: "2026-12-02",
    related: ["instagram-facebook-posting-limits", "social-media-approval-workflow"],
    faq: [
      {
        question: "Can one post really go to several accounts?",
        answer:
          "Yes. Accounts are grouped into a set, and a post can go to several accounts in the set at once. It stays one post in Posts, the calendar and analytics, while each account gets its own result.",
      },
      {
        question: "Which network still needs a person?",
        answer:
          "TikTok. Every TikTok post carries privacy and disclosure choices that a person confirms, so it is not posted from a CSV file, it cannot repeat, and it is not offered for feeds. Plan a moment to confirm it.",
      },
      {
        question: "Does the queue pick the time for me?",
        answer:
          "Yes, once you set weekly time slots for a set. A queued post takes the next free slot, so you can fill a week without opening a calendar and choosing each time by hand.",
      },
    ],
  },
  {
    slug: "instagram-facebook-posting-limits",
    title: "Instagram and Facebook posting limits",
    description:
      "The Instagram and Facebook limits SocialReins enforces: caption and comment counts, image and slide counts, cover images, and the posts the app refuses to send.",
    keywords: ["instagram caption limit", "facebook post character limit", "instagram carousel limit", "facebook page posting"],
    intro:
      "Instagram and Facebook connect together, but they accept different posts. This is what each surface takes, and what the app refuses before a post leaves.",
    published: "2026-11-29",
    updated: "2026-12-02",
    related: ["slashing-time-per-network", "schedule-post-to-several-networks"],
    faq: [
      {
        question: "Why can a Facebook post carry text but an Instagram post cannot?",
        answer:
          "Facebook Pages take a text-only post of up to 63,206 characters. Instagram needs at least one photo or video, so the app refuses an Instagram post with no media and names the reason.",
      },
      {
        question: "How long can a first comment be?",
        answer:
          "8,000 characters on Facebook and 2,200 on Instagram. A first comment exists on Facebook, Instagram, LinkedIn and YouTube only, so the app refuses one on the other networks.",
      },
      {
        question: "Can a cover image go on any video?",
        answer:
          "No. A cover is offered on Facebook, Instagram and YouTube, and only when the post holds exactly one video. It has to be a public https link, and Facebook and YouTube take a JPEG or PNG.",
      },
    ],
  },
  {
    slug: "bluesky-for-brands",
    title: "Bluesky for brands: posting and replies",
    description:
      "What a brand should know about Bluesky in SocialReins: the 300-character post, threads, the inbox, mentions, DMs, and likes and reposts as quiet activity.",
    keywords: ["bluesky for business", "bluesky posting", "bluesky replies", "bluesky automation"],
    intro:
      "Bluesky is the one network where publishing, the inbox and automations all work end to end in SocialReins. It is also the one that rewards a shorter, more direct voice.",
    published: "2026-11-29",
    updated: "2026-12-02",
    related: ["social-inbox-automations", "posting-cadence-small-team"],
    faq: [
      {
        question: "How long can a Bluesky post be?",
        answer:
          "300 characters, counted as the characters a reader sees rather than as bytes. Images and links go in the same post, and a thread can add up to 25 replies after the first one.",
      },
      {
        question: "Can SocialReins send a Bluesky DM to anyone?",
        answer:
          "No. A DM reaches only someone who follows you or takes DMs from anyone, so keep a public reply as the fallback when a DM is refused. Bluesky has no private reply to a comment.",
      },
      {
        question: "Do likes and reposts trigger an automation?",
        answer:
          "They can start one, but there is nobody to message or tag on a like or repost. Those triggers take only a follow back, a mail to your team or a stop, and they arrive as quiet activity within a minute or two.",
      },
    ],
  },
  {
    slug: "linkedin-page-posting-what-works",
    title: "LinkedIn Page posting: what works today",
    description:
      "What SocialReins can do on LinkedIn now: personal profile posts, the formats each post takes, why a Page waits for LinkedIn's approval, and no messaging.",
    keywords: ["linkedin page posting", "linkedin api posting", "linkedin company page tool", "linkedin scheduling"],
    intro:
      "LinkedIn is the network where the account type decides what a tool may do. A personal profile posts today. A Page waits for LinkedIn's own approval, and messages are not offered to apps at all.",
    published: "2026-11-29",
    updated: "2026-12-02",
    related: ["social-media-approval-workflow", "slashing-time-per-network"],
    faq: [
      {
        question: "Can SocialReins post to a LinkedIn Page today?",
        answer:
          "No. A Page needs LinkedIn's Community Management API approval for the app, with a registered organization, a verified Page and a Page administrator. Until that approval, a Page cannot be connected. The connect for Pages, posting as a Page and its comment automations are built and switch on after that approval.",
      },
      {
        question: "Can a personal LinkedIn profile post?",
        answer:
          "Yes. Connecting a personal profile with Share on LinkedIn lets it publish text, images, one video or one PDF. It cannot run an automation, because LinkedIn lets no app read the comments on a member's posts.",
      },
      {
        question: "Can SocialReins read or send LinkedIn messages?",
        answer:
          "No. LinkedIn gives apps no access to messages, so there is no LinkedIn inbox and no LinkedIn DM. Comments on a Page's posts are readable only after the same approval.",
      },
    ],
  },
];

export const guide = (slug: string) => guides.find((g) => g.slug === slug);

// "28 November 2026", the site's date style (components/legal-page.tsx).
export function longDate(iso: string) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export const site = "https://socialreins.com";
