// What SocialReins posts to each network, for the public /<network> pages.
// Mirrors brain's crates/core/src/post.rs and connectors, `limits` and `mediaTypes` in lib/posts.ts,
// and the table on /post-types. A value starts with "Yes", "No" or "Not yet".
export type Network = {
  slug: string;
  name: string;
  // What gets connected, e.g. "a Facebook Page".
  account: string;
  // For search results: 110 to 160 characters (tests/e2e/seo.spec.ts).
  description: string;
  rows: [string, string][];
  sections: { heading: string; text?: string; bullets?: string[] }[];
};

const NOT_YET = (what: string) => `Not yet. ${what} allows it; SocialReins does not post it yet.`;

export const networks: Network[] = [
  {
    slug: "bluesky",
    description: "What SocialReins posts to Bluesky: text up to 300 characters, up to 4 images, one video and threads of up to 25 replies.",
    name: "Bluesky",
    account: "a Bluesky account",
    rows: [
      ["Text only", "Yes, up to 300 characters."],
      ["Images", "Yes, up to 4. JPEG, PNG, WebP or GIF."],
      ["One video", "Yes. MP4 or MOV."],
      ["Thread (reply chain)", "Yes, up to 25 replies after the first post."],
      ["Photos and videos mixed in one post", "No. Bluesky takes images or one video, not both."],
      ["First comment", "No. Use a thread instead."],
      ["Video cover image", "No. Bluesky has no way to set one."],
    ],
    sections: [
      {
        heading: "Good to know",
        bullets: [
          "Bluesky takes images up to 1 MB. A larger photo is made smaller for you before it is posted; a larger GIF is refused.",
          "Links in the text become clickable.",
          "You connect with your handle and an app password, not your main password.",
        ],
      },
    ],
  },
  {
    slug: "threads",
    description: "What SocialReins posts to Threads: text up to 500 characters, carousels of up to 20 photos and videos, and reply threads.",
    name: "Threads",
    account: "a Threads account",
    rows: [
      ["Text only", "Yes, up to 500 characters."],
      ["Images", "Yes, up to 20 in a carousel. JPEG or PNG."],
      ["One video", "Yes. MP4 or MOV."],
      ["Photos and videos mixed in one post", "Yes, up to 20 slides."],
      ["Thread (reply chain)", "Yes, up to 25 replies after the first post."],
      ["GIF", "No."],
      ["First comment", "No. Use a thread instead."],
      ["Polls", NOT_YET("Threads")],
    ],
    sections: [
      {
        heading: "Good to know",
        bullets: [
          "The Threads inbox is in testing. Replies to your posts and posts that mention you arrive, you can reply (500 characters, an emoji counts as its bytes) and hide a reply under your post. Threads has no DMs, and an app cannot like, repost or follow there.",
          "An account connected before replies were added needs to be connected again once, to allow reading them.",
        ],
      },
    ],
  },
  {
    slug: "linkedin",
    description: "What SocialReins posts to LinkedIn: text up to 3,000 characters, up to 20 images, one video, a PDF document and a first comment.",
    name: "LinkedIn",
    account: "a LinkedIn account",
    rows: [
      ["Text only", "Yes, up to 3,000 characters."],
      ["Images", "Yes, up to 20. JPEG, PNG or GIF."],
      ["One video", "Yes. MP4."],
      ["PDF document", "Yes, one PDF. LinkedIn shows it as slides to swipe through."],
      ["First comment", "Yes, up to 1,250 characters."],
      ["Photos and videos mixed in one post", "No."],
      ["Thread (reply chain)", "No. LinkedIn has no threads."],
      ["Polls", NOT_YET("LinkedIn")],
    ],
    sections: [
      {
        heading: "Good to know",
        bullets: [
          "A video or a PDF must be the only file in its post.",
          "The first comment is a good place for a link.",
          "No inbox and no automations yet. LinkedIn lets an app read comments only on a Page's posts, after it approves the app, and never on a personal profile's. It gives apps no messages. Connecting a Page, posting as it, answering and liking its comments are built and switched off until that approval.",
        ],
      },
    ],
  },
  {
    slug: "facebook",
    description: "What SocialReins posts to a Facebook Page: text, up to 10 images, a Reel with its cover image, and a first comment under the post.",
    name: "Facebook",
    account: "a Facebook Page",
    rows: [
      ["Text only", "Yes, up to 63,206 characters."],
      ["Images", "Yes, up to 10. JPEG, PNG or GIF."],
      ["One video", "Yes, as a Reel. MP4 or MOV."],
      ["Cover image for a Reel", "Yes. JPEG or PNG."],
      ["First comment", "Yes, up to 8,000 characters."],
      ["Photos and videos mixed in one post", "No."],
      ["Stories", NOT_YET("Facebook")],
    ],
    sections: [
      {
        heading: "Good to know",
        bullets: [
          "SocialReins posts to Facebook Pages. Facebook does not let any tool post to a personal profile.",
          "One connect brings in your Pages and the Instagram accounts linked to them.",
        ],
      },
    ],
  },
  {
    slug: "instagram",
    description: "What SocialReins posts to Instagram: photos, Reels, carousels and Motion Carousels of up to 20 slides, covers and first comments.",
    name: "Instagram",
    account: "an Instagram business or creator account",
    rows: [
      ["One photo", "Yes. JPEG, PNG or WebP; PNG and WebP are turned into JPEG for you."],
      ["One video", "Yes, as a Reel. MP4 or MOV."],
      ["Carousel of photos", "Yes, 2 to 20 slides."],
      ["Motion Carousel (videos, or videos and photos mixed)", "Yes, 2 to 20 slides. Any slide can be a video."],
      ["Cover image for a Reel", "Yes. JPEG, PNG or WebP."],
      ["First comment", "Yes, up to 2,200 characters."],
      ["Caption", "Up to 2,200 characters."],
      ["Text only", "No. Instagram needs at least one photo or video."],
      ["Stories", NOT_YET("Instagram")],
    ],
    sections: [
      {
        heading: "Carousels and Motion Carousels",
        text: "A carousel is one post with several slides to swipe through. A Motion Carousel is a carousel where some or all of the slides are videos, so the slides move. Instagram takes both, and SocialReins posts both.",
        bullets: [
          "Up to 20 slides in one carousel. That is Instagram's own limit, not ours.",
          "Photos and videos can be mixed in any order.",
          "Instagram crops every slide to the shape of the first one, so make the first slide the shape you want.",
          "A carousel counts as one post toward Instagram's daily limit.",
          "One video on its own goes out as a Reel, not a carousel.",
        ],
      },
      {
        heading: "Motion Photo",
        text: "Instagram has no API for live or motion photos. Post the clip as an MP4 instead: on its own it goes out as a Reel, and with other photos or videos it becomes a slide in a Motion Carousel.",
      },
    ],
  },
  {
    slug: "youtube",
    description: "What SocialReins posts to YouTube: one video or Short with its title, description, thumbnail and a first comment under it.",
    name: "YouTube",
    account: "a YouTube channel",
    rows: [
      ["One video", "Yes. MP4 or MOV."],
      ["Shorts", "Yes. A short vertical video becomes a Short; YouTube decides."],
      ["Thumbnail (cover image)", "Yes. JPEG or PNG."],
      ["First comment", "Yes, up to 10,000 characters."],
      ["Title", "The first line of your text, up to 100 characters."],
      ["Description", "The rest of your text, up to 5,000 bytes."],
      ["Text only or images", "No. A YouTube post is always one video."],
    ],
    sections: [
      {
        heading: "Good to know",
        bullets: [
          "YouTube refuses the characters < and > in a title or description.",
          "YouTube only takes a custom thumbnail from a verified channel.",
          "The YouTube inbox is in testing. It reads comments on your videos and Shorts, and it is off until you turn it on for a channel, because every SocialReins team shares one daily YouTube quota. You can reply in public, hold or reject a comment and delete your own reply. YouTube has no DMs, private replies or likes for comments in its API.",
        ],
      },
    ],
  },
  {
    slug: "x",
    description: "What SocialReins posts to X: text up to 280 characters, up to 4 images, one GIF or video, and threads of up to 25 replies.",
    name: "X",
    account: "an X account",
    rows: [
      ["Text only", "Yes, up to 280 characters, counted the way X counts them."],
      ["Images", "Yes, up to 4. JPEG, PNG or WebP."],
      ["One GIF", "Yes. A GIF must be the only file in its post."],
      ["One video", "Yes. MP4 or MOV."],
      ["Thread (reply chain)", "Yes, up to 25 replies after the first post."],
      ["Photos and videos mixed in one post", "No."],
      ["First comment", "No. Use a thread instead."],
      ["Polls", NOT_YET("X")],
    ],
    sections: [
      {
        heading: "Good to know",
        bullets: ["X takes images up to 5 MB. A larger photo is made smaller for you before it is posted.", "The X inbox is in testing. It is off until you turn it on for an account, because X charges for every post, user and DM it returns."],
      },
    ],
  },
  {
    slug: "tiktok",
    description: "What SocialReins posts to TikTok: one video or a photo post of up to 35 photos, with a caption and your choice of who sees it.",
    name: "TikTok",
    account: "a TikTok account",
    rows: [
      ["One video", "Yes. MP4 or MOV."],
      ["Photo post", "Yes, 1 to 35 photos. JPEG, PNG or WebP."],
      ["Caption", "Up to 2,200 characters."],
      ["Who can see it", "You choose for every post, from the options your TikTok account offers."],
      ["Text only", "No. TikTok needs a video or photos."],
      ["First comment", "No."],
      ["Video cover image", "Not yet. TikTok only lets a tool pick a frame of the video."],
    ],
    sections: [
      {
        heading: "Good to know",
        bullets: [
          "TikTok asks you to say when a post promotes your own brand or is paid for by another one. The post form has both switches.",
          "A video and photos cannot go in the same post.",
          "Until TikTok finishes its review of SocialReins, TikTok only lets posts go out as private, and only from a private TikTok account.",
        ],
      },
    ],
  },
  {
    slug: "pinterest",
    description: "What SocialReins posts to Pinterest: image pins, carousels of 2 to 5 images and video pins, each with a title, link and alt text, on the board you pick.",
    name: "Pinterest",
    account: "a Pinterest account",
    rows: [
      ["One image", "Yes. JPEG, PNG or WebP; a WebP is turned into a JPEG for you."],
      ["Carousel of images", "Yes, 2 to 5 images."],
      ["One video", "Yes. MP4 or MOV, on its own."],
      ["Board", "You pick one for each pin, or set a default board for the account."],
      ["Title", "Optional, up to 100 characters."],
      ["Description", "The text of your post, up to 800 characters."],
      ["Link", "Optional. Where the pin leads, up to 2,048 characters."],
      ["Alt text", "Yes. A pin has one: the first image's, cut to 500 characters."],
      ["Text only", "No. A pin needs an image or a video."],
      ["Photos and videos mixed in one post", "No. A pin is images or one video, not both."],
      ["First comment", "No."],
      ["Thread (reply chain)", "No."],
      ["Video cover image", NOT_YET("Pinterest")],
    ],
    sections: [
      {
        heading: "Good to know",
        bullets: [
          "Pinterest shows pins made by an app with Trial access only to the account that made them. Until Pinterest approves the app behind your install for Standard access, your pins are visible only to you.",
          "Secret boards are not listed, so pick or default to a public or protected board.",
          "Pinterest has no way for a tool to read comments on pins, so there is no Pinterest inbox or automation.",
        ],
      },
    ],
  },
];

// What works on a network beyond posting, for its page and /post-types. The same facts as `us` in lib/compare.ts
// and the groups in lib/features.ts: stats on four networks (each gives its own numbers), no TikTok in a CSV or a repeat (each TikTok post needs
// a person's choices), no feeds for the two video-only networks. Inbox and automation states come from lib/features.ts.
const STATS: Record<string, string> = { bluesky: "likes, comments and shares", facebook: "likes, comments and shares", instagram: "likes and comments", youtube: "views, likes and comments" };
export function beyondPosting(slug: string, name: string, support: (feature: string) => string): [string, string][] {
  const tiktok = slug === "tiktok";
  const pinterest = slug === "pinterest";
  return [
    ["Bulk upload from a CSV file", tiktok ? "No. Every TikTok post needs its own privacy and disclosure choices, so post from the composer." : pinterest ? "Yes, for a row that names pinterest, with an image or a video and a default board on the account." : "Yes."],
    ["Recurring posts", tiktok ? "No. TikTok needs a person to confirm each post." : "Yes: daily, weekly or monthly."],
    ["Posts from an RSS or Atom feed", tiktok ? "No. Feeds are not offered for TikTok." : pinterest ? "No. A feed item has no image or board for a pin." : slug === "youtube" ? "No. YouTube takes video only." : slug === "instagram" ? "Yes. A feed item needs an image to go to Instagram." : "Yes."],
    ["Post analytics", STATS[slug] ? `Yes: ${STATS[slug]} for each post.` : "No."],
    ["Inbox", support("inboxes")],
    ["Automations", support("automations")],
  ];
}

export const network = (slug: string) => networks.find((n) => n.slug === slug);
