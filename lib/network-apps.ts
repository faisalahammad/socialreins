// The Network apps guide (/docs/self-hosted/apps): what a person does at each network to get the keys SocialReins needs.
//
// It is plain data with no JSX, so a test can hold it to brain's own list (brain/app/src/services/provider_apps.rs: the
// redirect and webhook paths, the scopes) and to .env.example (the variable names). components/docs.tsx draws it.
//
// Every statement here was read in the network's own developer pages, found in brain's code, or learned from our own
// reviews. Where a page did not say, the text says "we could not confirm" in plain words. Do not add a number or a step
// from memory: read the network's page first, and keep the date of the pages in `CHECKED`.

// The day the network's pages were last read for this guide.
export const CHECKED = "2026-12-17";

// The address brain's redirect and webhook paths hang on. A real install uses its own BRAIN_URL: the admin console's
// Social apps cards show each address in full, with a Copy button (brain sends `redirect_uri`, `redirect_uris` and
// `webhook_uris`, each its BRAIN_URL followed by the path).
export const addressOf = (brainUrl: string, path: string) => `${brainUrl.replace(/\/+$/, "")}${path}`;

export type Redirect = {
  path: string;
  // Where to paste it, or what it is for.
  use: string;
};

export type NetworkApp = {
  // brain's key for the network (`/v1/admin/settings/apps/{key}`).
  key: string;
  // The anchor of its section. components/admin-apps.tsx links to it through `appDocsHref` in lib/admin.ts.
  id: string;
  name: string;
  // Where the app is made.
  where: string;
  url: string;
  // One or two sentences on what this app connects.
  intro: string;
  // The row of the table at the top of the guide.
  glance: { setup: string; review: string; cost: string };
  // What to have before the first step: accounts, pages, addresses.
  needs: string[];
  steps: string[];
  redirect: Redirect[];
  webhooks: { path: string; use: string }[];
  scopes: string[];
  env: string[];
  // How long it takes and what it costs.
  time: string;
  // What works before the network approves the app, what does not, and what the network approves.
  modes: string[];
  // What to have ready for the network's review. Empty when the network has none.
  prepare: string[];
  mistakes: string[];
  // The network's own pages that the text rests on.
  official: { label: string; url: string }[];
};

export const networkApps: NetworkApp[] = [
  {
    key: "meta",
    id: "facebook-and-instagram",
    name: "Facebook and Instagram",
    where: "Meta for Developers",
    url: "https://developers.facebook.com/apps/",
    intro: "One Meta app connects both. People sign in with Facebook, then pick the Pages and the Instagram accounts linked to them.",
    glance: {
      setup: "One Meta app. Needs a Facebook Page, and for Instagram a professional account linked to it.",
      review: "Until Meta approves each permission, only people with a role on the app can connect.",
      cost: "We know of no fee from Meta.",
    },
    needs: [
      "A Facebook account to own the developer account. Meta asks you to accept its developer terms and to confirm an email address and a phone number with codes.",
      "A Facebook Page for each Page you want to connect. For Instagram, an Instagram Business or Creator account linked to that Page. A personal Instagram account cannot connect. The person who connects must be able to do tasks on the Page.",
      "A Meta Business portfolio is not needed to create the app, or to use it on Pages you own or manage. Meta says you need one when the app reaches data you do not own or manage, and Business Verification when other businesses use it (see Test mode and review).",
      "A public https address for brain. Meta sends its webhooks to it, and downloads your photos and videos from it when you publish to Instagram.",
      "A public privacy policy address, an app icon of 1024 by 1024 pixels, an app category, and an address that tells people how to ask you to delete their data. Meta asks for them when you take the app Live or send it for review. SocialReins does not write these texts for you.",
    ],
    steps: [
      "Open Meta for Developers, sign in with that Facebook account and accept the developer terms.",
      "Choose Create app. Give it a name and a contact email. For the use case choose Other, then for the app type choose Business. This is the combination Meta's own Instagram guide names for adding the Instagram product. Meta does not let you remove a use case afterwards, so if you pick another one, make a new app.",
      "On the app's dashboard, add the products Facebook Login (the classic one, not Facebook Login for Business: SocialReins opens the classic dialog and sends its own permission list), Instagram (choose API setup with Facebook login) and Webhooks.",
      "Open Facebook Login, Settings. Under Client OAuth Settings, add the redirect address below to Valid OAuth Redirect URIs. Meta compares it letter by letter.",
      "Open App settings, Basic. Copy the App ID, and the App secret (press Show). On the same page, add your Privacy Policy URL, the User Data Deletion address (a page that explains how to ask for deletion is allowed), the icon and the category.",
      "In the admin console, open Settings, Social apps, and the Facebook and Instagram card. Paste the App ID and the App secret, press Generate beside Webhook verify token, and press Save. Do this before the next step: Meta tests your webhook address the moment you save it there, and brain answers only once it knows the token.",
      "Back in Meta, open Webhooks. For the Page object, set the callback URL to the webhook address below and the verify token to the one on the card, then Verify and save, and subscribe the object to feed, messages, message_echoes, message_reactions, message_reads and messaging_postbacks. Do the same for the Instagram object, with comments, messages, message_reactions, messaging_seen and messaging_postbacks. brain subscribes each connected Page to its fields itself when someone connects it. Some apps have no Webhooks page. In ours, both are under Use cases, Engage with customers on Messenger, Customize: the Page's under Messenger API Settings, Configure webhooks, and Instagram's under Instagram settings, Edit Subscriptions.",
      "Under App roles, Roles, add every person who will connect an account, as a developer or a tester. Each accepts the invite in Meta.",
      "In SocialReins open Accounts, choose Add account and Facebook and Instagram, sign in, accept the permissions, pick the Pages and the Instagram accounts and confirm.",
    ],
    redirect: [{ path: "/connect/meta/callback", use: "Facebook Login, Settings, Valid OAuth Redirect URIs" }],
    webhooks: [{ path: "/webhooks/meta", use: "Webhooks, the callback URL of the Page and the Instagram object" }],
    scopes: [
      "pages_show_list",
      "pages_read_engagement",
      "pages_manage_posts",
      "business_management",
      "instagram_basic",
      "instagram_content_publish",
      "instagram_manage_contents",
      "pages_manage_metadata",
      "pages_messaging",
      "pages_manage_engagement",
      "pages_read_user_content",
      "instagram_manage_comments",
      "instagram_manage_messages",
      "instagram_manage_engagement",
    ],
    env: ["META_APP_ID", "META_APP_SECRET", "META_WEBHOOK_VERIFY_TOKEN"],
    time:
      "Setup is the nine steps above. Review is needed only when people outside your own team must connect. Meta's submission guide says a decision comes within a week, and its FAQ says it can take several weeks: our own first two rounds took 16 and 20 days. Business Verification, which Advanced access needs, usually takes a few days according to Meta's FAQ, and can take longer.",
    modes: [
      "Development mode, the default, needs no review. Only people with a role on the app can connect, and for them every permission above works on the Pages they manage, with Standard access. If you and your team all have a role on the app, you may never need a review.",
      "A person with no role on the app, such as a client or another business, can connect only after the app is Live and Meta has approved each permission for Advanced access. Advanced access needs Business Verification of your business. Meta also asks an app that serves other businesses to be a Tech Provider, for permissions such as business_management, pages_manage_posts and instagram_content_publish.",
      "Webhooks follow the same rule. Meta sends comments and messages from people with no role on the app only to a Live app with Advanced access. Until then, expect the Inbox to show only what people with a role on the app send.",
      "Agencies: the person who owns a client's Page has no role on your Meta app, so until the app is through App Review a client cannot connect their own Page. Only people you give a role can.",
      "Instagram comment likes need instagram_manage_engagement, which is why the list above has it. An account connected before it was added asks to be connected again.",
      "Meta's Human Agent feature (replying to a message after 24 hours, up to 7 days) is not a permission. Request it in Meta's App Review, and tick \"Meta approved the Human Agent feature\" on the card after it is granted.",
    ],
    prepare: [
      "The privacy policy address, the icon, the category, the contact email and the data deletion address from Before you start. Meta needs all of them to submit.",
      "For each permission, a use case text of your own: what a person does in SocialReins, and why this permission is needed.",
      "For each permission, a screen recording in English, 1080p or better. It must show the whole sign-in with Meta, the permission being granted, the action in SocialReins, and the result in Facebook or Instagram itself. Meta refused our first submission because our recordings stopped inside SocialReins.",
      "Upload the recordings as H.264. Meta's uploader refused the AV1 video our browser recorder wrote.",
      "At least one successful API call with each permission in the 30 days before you submit. The request button can stay grey for up to 2 days after.",
      "Step by step instructions for the reviewer, a public https site, and a way for the reviewer to sign in to your install: test it in a private window. Do not give Meta your own account. Meta may ask for a Facebook test account with the Tester role (it did for pages_messaging).",
      "Meta allows 3 submissions in progress and 15 in a rolling 30 days, so send the permissions together, not one by one.",
    ],
    mistakes: [
      "Saving the webhook in Meta before the verify token is saved in SocialReins. Meta's check fails: brain answers 404 until a token is saved and 403 for a wrong one.",
      "A redirect address that is not an exact match: http for https, a trailing slash, an old domain. Change every address when BRAIN_URL changes.",
      "Connecting with a Facebook account that has no role on the app while it is in Development mode.",
      "An Instagram account that is personal, or not linked to a Page.",
      "Skipping the webhook. Publishing works, but comments and messages never reach the Inbox.",
      "Pasting the Threads keys here. Threads is a second app (next section).",
    ],
    official: [
      { label: "Create an app", url: "https://developers.facebook.com/docs/development/create-an-app" },
      { label: "App Review submission guide", url: "https://developers.facebook.com/documentation/resp-plat-initiatives/individual-processes/app-review/submission-guide" },
      { label: "Webhooks", url: "https://developers.facebook.com/docs/graph-api/webhooks/getting-started" },
    ],
  },
  {
    key: "threads",
    id: "threads",
    name: "Threads",
    where: "Meta for Developers",
    url: "https://developers.facebook.com/apps/",
    intro: "Threads is its own Meta app, with its own app ID and secret. It is not part of the Facebook and Instagram app.",
    glance: {
      setup: "A second Meta app with the Threads API use case.",
      review: "Testers can use every permission. Everyone else needs Meta's approval for each one.",
      cost: "We know of no fee from Meta.",
    },
    needs: [
      "A Meta developer account, made as in the Facebook and Instagram section.",
      "A Threads profile for each account you connect.",
      "A public https address for brain. Threads downloads your photos and videos from it when you publish.",
      "A public privacy policy address and a data deletion address, as for the Meta app. Meta asks for them when you send the app for review.",
    ],
    steps: [
      "In Meta for Developers, choose Create app again. This is a second app: do not reuse the Facebook and Instagram one.",
      "For the use case choose Access the Threads API.",
      "Open the app's Settings. Copy the Threads app ID and the Threads app secret. They are not the ones on Settings, Basic.",
      "In the same Settings, under Client OAuth Settings, add the redirect address below as a valid redirect URI.",
      "Under Use cases, add the permissions below. threads_basic is always on and cannot be removed.",
      "Add your Threads profile as a tester: in Settings choose Add or Remove Threads Test Users, which opens App roles, Roles, and add a Threads Tester. The person accepts the invite in Threads, under Website permissions in the account's settings.",
      "In the admin console, open Settings, Social apps, and the Threads card. Paste the app ID and secret and press Save. Then open Accounts, choose Add account and Threads.",
      "Optional, for replies and mentions as they happen: under Use cases add the sub-use case Get real-time notifications with Threads Webhooks, and set the callback URL to the webhook address below and the verify token to a long random word, for replies and mentions. Save the same word first in the Webhook verify token (optional) box on the Threads card. Threads sends webhooks only to a published app. Without them SocialReins reads replies and mentions about every 5 minutes.",
    ],
    redirect: [{ path: "/connect/threads/callback", use: "Settings, Client OAuth Settings, valid redirect URIs" }],
    webhooks: [{ path: "/webhooks/threads", use: "The Threads webhooks callback URL (optional)" }],
    scopes: ["threads_basic", "threads_content_publish", "threads_manage_replies", "threads_delete", "threads_read_replies", "threads_manage_mentions", "threads_manage_insights"],
    env: ["THREADS_APP_ID", "THREADS_APP_SECRET", "THREADS_WEBHOOK_VERIFY_TOKEN"],
    time:
      "Setup is the steps above. Review is the same Meta App Review as for Facebook, per permission. We found no time that Meta states for Threads alone, so use the Meta figures: a decision within about a week according to its guide, several weeks according to its FAQ.",
    modes: [
      "While the app is in development, only people you add as Threads testers can connect, and for them every permission works with no review.",
      "Anyone else can connect only after the app is published and Meta has approved each permission.",
      "threads_read_replies, threads_manage_mentions and threads_manage_insights (the Threads inbox and post analytics) are the ones to watch: until Meta approves them, only testers can use them. The app status page shows where our own Cloud app stands on them.",
      "From March 22, 2027 Meta lets only public profiles of people 18 or older use the Threads API. Any other profile is disconnected that day and cannot connect.",
      "Threads gives apps no messages, no like, no repost and no follow, so none of those exist in SocialReins.",
    ],
    prepare: [
      "The same pieces as for the Meta app: a privacy policy address, a data deletion address, a use case text for each permission and a recording for each, in English, ending in the Threads app itself (Meta refused our first Threads recordings for stopping inside SocialReins).",
      "For the reply and mention permissions, a recording with a second account that has a Tester role: it replies to a post or mentions the profile, and the recording shows the result in SocialReins and in Threads.",
    ],
    mistakes: [
      "Using the keys of the Facebook and Instagram app. Threads has its own.",
      "Copying the ID and secret from Settings, Basic. Take them from the Threads settings.",
      "Not accepting the tester invite in Threads. Until it is accepted, connecting fails for that profile.",
      "Turning on the webhook in Meta before the verify token is saved in SocialReins.",
    ],
    official: [
      { label: "Create a Threads app", url: "https://developers.facebook.com/docs/development/create-an-app/threads-use-case" },
      { label: "Get started with the Threads API", url: "https://developers.facebook.com/docs/threads/get-started" },
      { label: "Threads webhooks", url: "https://developers.facebook.com/docs/threads/webhooks" },
    ],
  },
  {
    key: "linkedin",
    id: "linkedin",
    name: "LinkedIn",
    where: "LinkedIn Developers",
    url: "https://www.linkedin.com/developers/apps",
    intro: "This connects a person's own profile: posts go out as the person who connects. Company Pages need a second app (see LinkedIn Pages).",
    glance: {
      setup: "A LinkedIn app attached to a Company Page.",
      review: "None for posting as a person.",
      cost: "We know of no fee from LinkedIn.",
    },
    needs: [
      "A LinkedIn account.",
      "A LinkedIn Company Page. LinkedIn asks every new app for one, and the link between them cannot be undone. If you have none, make a Page for your project first.",
      "A super admin of that Page, who must verify the app: LinkedIn gives them 30 days to approve.",
      "A public https address for brain: LinkedIn accepts only https redirect addresses.",
    ],
    steps: [
      "Open LinkedIn Developers, My apps, Create app. Name it and choose your Company Page.",
      "Open the app's Settings tab and choose Verify, then Generate URL. Send the link to a super admin of the Page, who approves it. We could not confirm whether the two products below work before they approve, so do this first.",
      "On the Products tab, request Sign In with LinkedIn using OpenID Connect and Share on LinkedIn. LinkedIn lists both as self-service products.",
      "On the Auth tab, add the redirect address below. It must be https and absolute, with no # in it. Copy the Client ID and the Primary Client Secret.",
      "In the admin console, open Settings, Social apps, and the LinkedIn card. Paste the Client ID and secret and press Save. Then open Accounts, choose Add account and LinkedIn: the person signs in with LinkedIn and allows the permissions.",
    ],
    redirect: [{ path: "/connect/linkedin/callback", use: "Auth tab, Authorized redirect URLs" }],
    webhooks: [],
    scopes: ["openid", "profile", "email", "w_member_social"],
    env: ["LINKEDIN_CLIENT_ID", "LINKEDIN_CLIENT_SECRET"],
    time:
      "No review for the two products. LinkedIn's access tokens last 60 days and only a limited set of partners get a refresh token, so each person reconnects about every two months: SocialReins shows the account as expiring. Share on LinkedIn allows 150 requests per member a day and 100,000 per app a day.",
    modes: [
      "Posting as a person has no test mode to leave: LinkedIn describes both products as self-service, so it works for anyone who connects.",
      "A profile only publishes. LinkedIn gives apps no messages, and lets no app read the comments on a person's posts.",
    ],
    prepare: ["Nothing for the two products."],
    mistakes: [
      "A redirect address that does not match: LinkedIn answers 401 with \"Redirect_uri doesn't match\".",
      "Asking for a permission before its product is on the app: LinkedIn refuses the scope. Add both products first.",
      "Adding a product after people connected. A person who connected with fewer permissions has to connect again.",
      "Expecting a Company Page here. This app connects personal profiles only.",
    ],
    official: [
      { label: "Getting access", url: "https://learn.microsoft.com/en-us/linkedin/shared/authentication/getting-access" },
      { label: "Authorization code flow", url: "https://learn.microsoft.com/en-us/linkedin/shared/authentication/authorization-code-flow" },
    ],
  },
  {
    key: "linkedin-pages",
    id: "linkedin-pages",
    name: "LinkedIn Pages",
    where: "LinkedIn Developers",
    url: "https://www.linkedin.com/developers/apps",
    intro: "A second LinkedIn app, for Company Pages. LinkedIn gives its Community Management API only to a new app with no other product, so the app for profiles cannot be used.",
    glance: {
      setup: "A second LinkedIn app with one product, the Community Management API.",
      review: "LinkedIn must approve the app before any Page can connect.",
      cost: "We know of no fee from LinkedIn.",
    },
    needs: [
      "A registered legal organization with a commercial use: LinkedIn asks for its legal name, address, website and privacy policy.",
      "A business email address. LinkedIn says a personal one fails.",
      "A verified LinkedIn Company Page for the app, and a super admin of it who verifies the app.",
      "A public https address for brain: LinkedIn accepts only https redirect addresses.",
    ],
    steps: [
      "Open LinkedIn Developers, My apps, Create app. Make a new app, choose your Company Page, and add no other product to it.",
      "Open the app's Settings tab, choose Verify, then Generate URL, and have a super admin of the Page approve it.",
      "On the Products tab, request the Community Management API and fill in LinkedIn's form.",
      "On the Auth tab, add the redirect address below. Copy the Client ID and the Primary Client Secret.",
      "In the admin console, open Settings, Social apps, and the LinkedIn Pages card. Paste the Client ID and secret and press Save.",
      "After LinkedIn approves the app, tick \"LinkedIn approved the Community Management API\" on the same card, or set LINKEDIN_COMMUNITY_API=true. Accounts, Add account then offers LinkedIn Pages, which adds every Page the person who signs in administers.",
    ],
    redirect: [{ path: "/connect/linkedin-pages/callback", use: "Auth tab, Authorized redirect URLs" }],
    webhooks: [],
    scopes: ["rw_organization_admin", "r_organization_social_feed", "w_organization_social_feed", "w_organization_social"],
    env: ["LINKEDIN_PAGES_CLIENT_ID", "LINKEDIN_PAGES_CLIENT_SECRET"],
    time: "LinkedIn states no review time. Its access tokens last 60 days, so each person reconnects about every two months unless LinkedIn gives your app refresh tokens.",
    modes: [
      "Before the approval no Page can be connected. Profiles keep working through their own app.",
      "The approval begins with a development tier: 500 calls per app and 100 per member a day, no webhooks, with 12 months to finish. SocialReins reads a Page's comments every three hours to stay inside it.",
      "LinkedIn moves you to a standard tier after a screen recording and test logins.",
      "A person writes and sends each reply: LinkedIn's terms forbid automated posting, so no automation runs on LinkedIn. We applied for this approval ourselves on 2026-12-24 and have no answer yet, so none of this has run against a real Page.",
    ],
    prepare: ["The legal details above, and for the standard tier a screen recording of the integration and test logins."],
    mistakes: [
      "Asking for the Community Management API on an app that already has another product. LinkedIn wants a new app.",
      "Ticking the approval before LinkedIn gave it: LinkedIn then refuses every Page connect.",
      "Signing in as someone who does not administer the Page. Only a Page's administrators can add it.",
    ],
    official: [
      { label: "Community Management app review", url: "https://learn.microsoft.com/en-us/linkedin/marketing/community-management-app-review" },
      { label: "Authorization code flow", url: "https://learn.microsoft.com/en-us/linkedin/shared/authentication/authorization-code-flow" },
    ],
  },
  {
    key: "x",
    id: "x",
    name: "X",
    where: "the X developer console",
    url: "https://developer.x.com",
    intro: "X has no review. It bills the app for what it uses, so the app needs credits before anything is posted.",
    glance: {
      setup: "An app with OAuth 2.0, and prepaid credits.",
      review: "None. X does not review apps.",
      cost: "Pay as you go. A post costs money, and so does every read.",
    },
    needs: [
      "An X account and a login to the X developer console. You accept the Developer Agreement and describe how you will use the API.",
      "A card to buy credits. X bills by use, with prepaid credits and no subscription. The price page we read lists $0.015 for a post, $0.20 for a post that contains a link, $0.005 for each post read, $0.010 for each user or direct message read, and $0.015 for each direct message sent. X says prices may change: read its pricing page before you buy credits, and set a spending limit.",
      "A public https address for brain.",
    ],
    steps: [
      "Open the X developer console, sign in, accept the Developer Agreement and describe your use.",
      "Create an app: a name, a description and the use case. If the console asks you to create a project first, do that.",
      "Open the app's User authentication settings and choose Set up.",
      "Choose OAuth 2.0. For the type choose Web App, Automated App or Bot: these are confidential clients, and they get a Client ID and Client Secret. New OAuth 2.0 apps have no permission menu: SocialReins asks for the scopes below when you connect, and a person may untick the inbox four and still publish.",
      "Add the redirect address below as the callback URI, and any address you own as the website URL. X compares the callback exactly.",
      "Open Keys and tokens. Copy the OAuth 2.0 Client ID and Client Secret. X shows the secret once, so store it at once. These are not the API Key and Secret.",
      "Buy credits in the console and set a spending limit.",
      "In the admin console, open Settings, Social apps, and the X card. Paste the Client ID and secret and press Save. Then open Accounts, choose Add account and X.",
    ],
    redirect: [{ path: "/connect/x/callback", use: "User authentication settings, Callback URI" }],
    webhooks: [],
    scopes: ["tweet.read", "tweet.write", "users.read", "offline.access", "media", "dm.read", "dm.write", "like.write", "tweet.moderate.write"],
    env: ["X_CLIENT_ID", "X_CLIENT_SECRET"],
    time:
      "Setup is the steps above and takes no waiting: X does not review apps. What it costs depends on how much you post and read. When the credits run out X refuses the calls, and SocialReins says the app is out of credits.",
    modes: [
      "There is no test mode and no approval to wait for. The app works for any account that connects, as soon as it has credits.",
      "The last four scopes are for the inbox (direct messages, likes, hiding a reply). A person may untick them when X asks, and still publish. An account connected without them is asked to reconnect once before it can read DMs, like and hide. Reconnecting from the reply screens asks for all of them again.",
      "The inbox is off for each account until a team turns it on and sets its monthly budget, because X bills every post, user and message it returns.",
      "Post stats are off too: X bills about $0.005 for each post read. Switch them on on the X card (Settings, Social apps) or with X_POST_STATS=true. A post is read once a day for a week, and reading stops at 1,000 posts a month (X_STATS_MONTHLY_READS).",
      "X limits calls. Its documentation lists 100 posts per 15 minutes for each user and 10,000 posts a day for each app, and 15 direct messages per 15 minutes for each user.",
      "X's permission menus are OAuth 1.0a only and are disabled for newly created apps, with OAuth 1.0a retiring on 31 March 2027. SocialReins uses OAuth 2.0 Authorization Code with PKCE and asks for scopes at connect. X replaced the media.write scope with media; tokens granted the old alias keep working.",
    ],
    prepare: [],
    mistakes: [
      "Copying the API Key and Secret instead of the OAuth 2.0 Client ID and Client Secret.",
      "A callback address that does not match exactly.",
      "Losing the Client Secret. X shows it once: make a new one.",
      "Running out of credits. Posts and reads fail until you add more.",
      "Posting links without knowing they cost more: the price page lists a post with a link at 13 times a plain post.",
    ],
    official: [
      { label: "X API pricing", url: "https://docs.x.com/x-api/getting-started/pricing" },
      { label: "Developer apps", url: "https://docs.x.com/resources/fundamentals/developer-apps" },
      { label: "OAuth 2.0 authorization code flow", url: "https://docs.x.com/resources/fundamentals/authentication/oauth-2-0/authorization-code" },
    ],
  },
  {
    key: "tiktok",
    id: "tiktok",
    name: "TikTok",
    where: "TikTok for Developers",
    url: "https://developers.tiktok.com/apps",
    intro: "TikTok has two reviews: one for the app, and a second one, the Direct Post audit, before a post can be public. Plan for both.",
    glance: {
      setup: "A Web app with Login Kit and Content Posting API, and a verified domain.",
      review: "Until the audit passes, posts are private and the account must be private.",
      cost: "We know of no fee from TikTok.",
    },
    needs: [
      "A TikTok account to post from, and a login to TikTok for Developers. TikTok recommends an organization account over an individual one for real integrations.",
      "A website of your own for the app's official website URL, with your privacy policy and terms of service visible on it and not behind a menu. TikTok has to verify those addresses before you submit.",
      "Access to your domain's DNS, or a place to put a file: TikTok downloads your media itself, and refuses a link whose domain you have not verified.",
      "A public https address for brain: TikTok accepts only https redirect addresses.",
      "An app icon (1024 by 1024 pixels, JPEG or PNG, up to 5 MB), a category and a description.",
    ],
    steps: [
      "Open TikTok for Developers, sign in, choose Manage apps and Connect an app.",
      "Fill in the name (not a social media brand, and not only a description of what the app does), the icon, the category and the description. Choose the Web platform and give the official website URL, then the terms of service and privacy policy addresses.",
      "Add the products Login Kit and Content Posting API. In the Content Posting API settings, turn on Direct Post.",
      "Under Login Kit, add the redirect address below. TikTok wants an address that is absolute, https and fixed: no parameters, no #, no wildcards.",
      "Under the app's URL properties, verify the domain of your BRAIN_URL (for api.example.com, verify example.com or api.example.com). brain gives TikTok media links that start with your BRAIN_URL and /media/, and TikTok refuses a link from a domain you have not verified (url_ownership_unverified). A domain is verified by adding the signature TikTok shows you to your DNS (a TXT record, in our case); a URL prefix is verified by uploading a signature file. A verified domain covers its subdomains.",
      "To test first, add a sandbox in the app's Sandbox tab and add your own TikTok accounts to it as target users (up to 10 accounts, up to 5 sandboxes). A sandbox has its own Client key and secret and needs its own domain verification.",
      "Copy the Client key and the Client secret from the app, or the sandbox.",
      "In the admin console, open Settings, Social apps, and the TikTok card. Paste the Client key and secret and press Save. Then open Accounts, choose Add account and TikTok.",
      "When you are ready, submit the app for review, then apply for the Direct Post audit. When you change from the sandbox keys to the live ones, paste the live ones and connect each account again: TikTok gives each app its own id for the same account.",
    ],
    redirect: [{ path: "/connect/tiktok/callback", use: "Login Kit, Redirect URI" }],
    webhooks: [],
    scopes: ["user.info.basic", "video.upload", "video.publish", "video.list"],
    env: ["TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET"],
    time:
      "TikTok's FAQ says the app review takes several days to two weeks: ours took 11 days. It publishes no time for the Direct Post audit. We expect 2 to 4 weeks. Our first application was refused with no reason given, and we applied again. The domain check is quick once the DNS record shows up.",
    modes: [
      "In the sandbox, only the target users you added can sign in, and TikTok does not offer public videos there.",
      "Until the Direct Post audit passes, an app can only post as private, and only to an account whose own privacy is set to private in TikTok, and TikTok limits it to 5 posting users in 24 hours. TikTok refuses a public account with unaudited_client_can_only_post_to_private_accounts, and SocialReins words it as \"set the account to private in TikTok\".",
      "TikTok has no call to delete a post, so a post is taken down by hand in the TikTok app. It has no comment or message calls either, so there is no TikTok inbox.",
      "video.list is only for post stats of public videos, and SocialReins does not ask for it at first. After TikTok approves the Display API for your app, tick \"TikTok approved the Display API (video.list)\" on the TikTok card (Settings, Social apps), or set TIKTOK_VIDEO_LIST=true, and connect each account again. Ticked too early, TikTok refuses every connect.",
      "TikTok lists an app for private or personal use as a reason to refuse it. A personal self-hosted install may therefore not pass the review. We found no way round that.",
    ],
    prepare: [
      "For the app review: a written explanation for each product and scope, 1 to 5 demo videos of up to 50 MB each, the website address with the privacy policy and terms visible, and the redirect address. The demo videos must show a domain that matches the website address. TikTok expects the app to have used the sandbox first.",
      "For the audit: TikTok's Content Sharing Guidelines. SocialReins follows them in the composer: the person picks who can see a post (there is no default), interactions start off, a disclosure for a brand is offered, and TikTok's consent line is shown. Record a real post made that way, with TikTok's permission screen showing the three scopes and the result in the TikTok app.",
      "TikTok refuses apps whose icon looks like a known brand, whose website address is a landing or login page, that still hold scopes they do not use, or that are still in development.",
    ],
    mistakes: [
      "Not verifying the domain of BRAIN_URL: every post fails with url_ownership_unverified once posting is allowed.",
      "Trying to post to a public account before the audit passes.",
      "Not turning on Direct Post in the Content Posting API settings.",
      "A redirect address with a parameter, a # or a wildcard.",
      "Pasting the sandbox keys into a live install, or the live keys into a sandbox test.",
    ],
    official: [
      { label: "Create an app", url: "https://developers.tiktok.com/doc/getting-started-create-an-app" },
      { label: "Media transfer guide", url: "https://developers.tiktok.com/doc/content-posting-api-media-transfer-guide" },
      { label: "App review guidelines", url: "https://developers.tiktok.com/doc/app-review-guidelines" },
      { label: "Content sharing guidelines", url: "https://developers.tiktok.com/doc/content-sharing-guidelines" },
    ],
  },
  {
    key: "google",
    id: "youtube",
    name: "YouTube",
    where: "the Google Cloud console",
    url: "https://console.cloud.google.com/apis/credentials",
    intro: "YouTube uses a Google OAuth client. The same client can also serve Google sign-in and Google Drive for media.",
    glance: {
      setup: "A Google Cloud project with the YouTube Data API and an OAuth client.",
      review: "In Testing, only listed test users connect, and Google ends their access after 7 days.",
      cost: "We found no fee for the YouTube Data API, only a daily quota.",
    },
    needs: [
      "A Google account and a Google Cloud project. We found nothing that says the YouTube Data API needs billing, only a daily quota.",
      "A YouTube channel for each connection. The person who connects chooses the Google account and then the channel, a Brand Account channel included.",
      "For Google's verification later: a home page and a privacy policy page on a domain you own, a support email, a logo, and the domain verified in Google Search Console.",
      "A public https address for brain. Google accepts http only for localhost.",
    ],
    steps: [
      "Open the Google Cloud console and create a project, or choose one.",
      "Under APIs and Services, Library, enable YouTube Data API v3. Do this first, or the YouTube scopes do not appear in the next steps.",
      "Open Google Auth platform. Under Branding, give the app name, a support email (an address you read, or a Google Group you manage) and the contact email Google writes to. For verification later, add the logo, the home page and privacy policy addresses and your authorized domain.",
      "Under Audience, choose the user type. External is the usual one. Internal needs a Google Workspace organization. Personal limits the app to the one account that made it, skips Google's verification and the 7 day limit, and cannot be changed later: it may suit a one-person install, and we have not tried it with SocialReins. For External, add your Google account, and each person who will connect, as test users.",
      "Under Data Access, choose Add or remove scopes and add the three below. Add drive.file too if you will use Google Drive for media.",
      "Under Clients, choose Create client and the type Web application. Add the redirect address below. If you also want Google sign-in or Google Drive, add those two addresses to the same client: it serves all three.",
      "Copy the Client ID and the Client secret. Google shows the secret only once, so store it at once.",
      "In the admin console, open Settings, Social apps, and the Google card. Paste the Client ID and secret and press Save. Then open Accounts, choose Add account and YouTube.",
    ],
    redirect: [
      { path: "/connect/youtube/callback", use: "YouTube (required)" },
      { path: "/auth/google/callback", use: "Google sign-in (optional)" },
      { path: "/connect/drive/callback", use: "Google Drive for media (optional)" },
    ],
    webhooks: [],
    scopes: ["youtube.upload", "youtube.readonly", "youtube.force-ssl", "drive.file"],
    env: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
    time:
      "Setup is the steps above. The brand check usually takes minutes, and you publish the branding before Google lets you send the scopes. All three YouTube scopes are sensitive, so they need verification: Google's page says up to 10 days, and its console told us 4 to 6 weeks when we applied in December 2026. For a larger quota you also fill in Google's YouTube API Services audit and quota extension form, and Google states no time for it.",
    modes: [
      "While the consent screen is in Testing, only your listed test users can connect (up to 100), and Google ends their access after 7 days. Each of them then connects again. Publishing the app, which moves it to In production, lifts both limits.",
      "An app in production that Google has not verified, and that asks for sensitive scopes, shows people a warning screen and is capped at 100 new users for the life of the project. Verification removes both.",
      "Google does not make uploads from an unverified project private. Its upload guide says they are not restricted, and that you do not need an audit to upload public or unlisted videos.",
      "Uploads and reads count against a daily quota for the whole project. At the time of writing Google's quota page lists 100 video uploads and 10,000 units a day for everything else, and a reply to a comment costs 50 units. A higher quota needs the audit form.",
      "Set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET or neither: with only one, brain refuses to start.",
    ],
    prepare: [
      "The domain verified in Search Console, the logo and the branding, a public home page, and a privacy policy on the same domain that the consent screen links to.",
      "A written reason for each sensitive scope. The form has one box of 1,000 characters for all of them.",
      "An unlisted video on YouTube that shows the consent flow in English: the app name on the screen, and the client ID visible in the address bar.",
    ],
    mistakes: [
      "redirect_uri_mismatch: the scheme, the case and a trailing slash all have to match. Raw IP addresses, wildcards and # are refused.",
      "A client of the wrong type. Use Web application: a Desktop client has no redirect addresses.",
      "Forgetting that Testing ends access after 7 days, and wondering why an account asks to reconnect every week.",
      "Not enabling the YouTube Data API before adding the scopes.",
      "Losing the Client secret. Google shows it once: make a new one on the same client.",
    ],
    official: [
      { label: "OAuth client setup", url: "https://support.google.com/cloud/answer/15549257" },
      { label: "Audience and test users", url: "https://support.google.com/cloud/answer/15549945" },
      { label: "Sensitive scope verification", url: "https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification" },
      { label: "YouTube quota costs", url: "https://developers.google.com/youtube/v3/determine_quota_cost" },
    ],
  },
  {
    key: "pinterest",
    id: "pinterest",
    name: "Pinterest",
    where: "the Pinterest developer site",
    url: "https://developers.pinterest.com/apps/",
    intro: "Pinterest gives a new app Trial access. Pins made with it are visible only to you until Pinterest approves Standard access.",
    glance: {
      setup: "A Pinterest app, asked for through Connect app.",
      review: "Trial access first: pins stay private. Standard access needs a demo video.",
      cost: "We know of no fee from Pinterest.",
    },
    needs: [
      "A Pinterest account (a business account is suggested) with a verified email address. This account owns the app.",
      "A public privacy policy address, which the form asks for.",
      "A name for the app of at least 3 Latin letters or numbers that does not contain \"Pinterest\".",
      "A public https address for brain. Pinterest downloads your images from it.",
    ],
    steps: [
      "Sign in to the Pinterest developer site with the account that will own the app. Under My apps, accept the Developer Terms.",
      "Choose Connect app. Give it a name, describe what it does, link your privacy policy and submit the form to ask for Trial access. Pinterest emails you the answer.",
      "When it is approved, open the app: My apps, Manage, the Configure tab, Redirect URIs, and add the redirect address below. Pinterest compares it exactly, and the address must not redirect again.",
      "Copy the App id and the App secret from My apps.",
      "In the admin console, open Settings, Social apps, and the Pinterest card. Paste the App id and secret and press Save. Then open Accounts, choose Add account and Pinterest.",
      "A pin goes to a board you pick, or to the account's default board, which you set under Accounts after connecting. Secret boards are not listed.",
      "To make pins public, choose Upgrade on the app's card. See Test mode and review.",
    ],
    redirect: [{ path: "/connect/pinterest/callback", use: "Configure tab, Redirect URIs" }],
    webhooks: [],
    scopes: ["boards:read", "boards:write", "pins:read", "pins:write", "user_accounts:read"],
    env: ["PINTEREST_APP_ID", "PINTEREST_APP_SECRET"],
    time:
      "Pinterest emails the answer to the Trial request. We could not find a time that Pinterest states for it, or for Standard access.",
    modes: [
      "Sandbox is a separate test address (api-sandbox.pinterest.com) with its own token, which SocialReins does not use.",
      "Trial access works on the real address, but every pin and board the app makes is visible only to the account that made it. Pinterest allows the whole app 1,000 requests and 300 pin or board changes a day.",
      "Standard access makes pins public and allows 100 changes a minute for each user. Pinterest can change these limits.",
      "Pinterest gives tools no way to read comments, so there is no Pinterest inbox or automation.",
    ],
    prepare: [
      "For Standard access: confirm the use case and the privacy policy address, and upload a demo video. It has to show the sign-in with Pinterest (OAuth) and a pin made through your app. Pinterest does not accept wireframes. A screen recording of the real flow is what it wants.",
      "Pinterest refuses videos that leave out the sign-in, apps that do not use OAuth, apps that collect passwords or cookies, and generic demos.",
    ],
    mistakes: [
      "Expecting Trial pins to be public. They are visible only to you.",
      "A redirect address that does not match exactly, or one that redirects again.",
      "Calling the app a name with \"Pinterest\" in it.",
      "A demo video for Standard access that skips the sign-in.",
    ],
    official: [
      { label: "Connect an app", url: "https://developers.pinterest.com/docs/getting-started/connect-app/" },
      { label: "Access tiers", url: "https://developers.pinterest.com/docs/key-concepts/access-tiers/" },
      { label: "Rate limits", url: "https://developers.pinterest.com/docs/reference/rate-limits/" },
    ],
  },
];

// The networks that need no app of ours, and how each one connects.
export const noAppNetworks: { name: string; how: string }[] = [
  { name: "Bluesky", how: "you connect with your handle and an app password" },
  { name: "Mastodon", how: "you type your server, and SocialReins registers itself there when you connect" },
  { name: "Telegram", how: "you make a bot of your own with @BotFather and give SocialReins its token" },
];
