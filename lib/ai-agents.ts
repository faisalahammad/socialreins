// The AI agents that connect to SocialReins over MCP: the order of this list is the header menu, three columns row by row.
// Each page is honest about what is live: every agent can use the remote MCP server, and only the agents named in the steps
// have a plugin or marketplace listing today.

export const SOCIALREINS_MCP = "https://brain.socialreins.com/mcp";
export const SOCIALREINS_CONNECT_PROMPT = `Add a custom MCP connector named SocialReins with the address ${SOCIALREINS_MCP}. It uses OAuth, so give me the sign-in link to pick my team and access level. Then call list-social-sets and tell me what you see.`;

export type AgentStep = { title: string; body: string; code?: string };

export type AiAgent = {
  slug: string;
  name: string;
  kind: string;
  // The h1 and the short line under it.
  headline: string;
  intro: string;
  // One line for the hub and the menu summary.
  short: string;
  // For search results: 110 to 160 characters, unique.
  seoTitle: string;
  seoDescription: string;
  keywords: string[];
  // How the agent connects and where it stands today.
  method: string;
  status: string;
  about: string;
  steps: AgentStep[];
  prompt: string;
};

export const aiAgents: AiAgent[] = [
  {
    slug: "chatgpt",
    name: "ChatGPT",
    kind: "Chat assistant",
    headline: "Schedule social media posts with ChatGPT",
    short: "Draft and schedule through the MCP connector or app",
    intro:
      "Connect SocialReins to ChatGPT as an MCP connector, then describe the post, the networks and the time. ChatGPT drafts and schedules it in your SocialReins calendar, and you keep the final yes.",
    seoTitle: "ChatGPT and SocialReins: schedule posts by chat",
    seoDescription:
      "Connect ChatGPT to SocialReins over MCP to list accounts, draft posts, schedule them across nine networks and keep publishing under human approval.",
    keywords: ["chatgpt social media scheduler", "chatgpt mcp connector", "socialreins chatgpt"],
    method: "MCP connector or custom app",
    status:
      "The SocialReins plugin for ChatGPT is in OpenAI review (submitted 2026-12-19). A custom MCP connector works today.",
    about:
      "ChatGPT is OpenAI's chat assistant. Add SocialReins as a connector and it can call SocialReins tools from a normal conversation on the web, desktop or mobile.",
    steps: [
      {
        title: "Add the connector",
        body: "In ChatGPT, open Settings, Connectors, turn on Developer mode when your plan asks for it, and add a custom connector with this address.",
        code: SOCIALREINS_MCP,
      },
      {
        title: "Sign in with OAuth",
        body: "Choose Sign in when ChatGPT opens SocialReins, pick the team and choose Full access or Read only. The address never carries a token.",
      },
      {
        title: "Ask for a post",
        body: "Ask ChatGPT to list your SocialReins sets, draft a post for a network and schedule it. It validates before creating when asked.",
      },
    ],
    prompt:
      "List my SocialReins sets, draft next week's launch posts for LinkedIn and X in my voice, and schedule them for Tuesday at 09:00. Leave anything uncertain as a draft.",
  },
  {
    slug: "openai-dots",
    name: "OpenAI dots",
    kind: "Always-on assistant",
    headline: "Run your social media with OpenAI dots",
    short: "Background work from the connectors added in ChatGPT",
    intro:
      "OpenAI dots work in the background from their own cloud computer. When SocialReins is connected as a ChatGPT app or custom MCP connector, a dot that can use ChatGPT connectors can plan posts, check your calendar and send work for approval.",
    seoTitle: "OpenAI dots and SocialReins: schedule social posts",
    seoDescription:
      "Use OpenAI dots with SocialReins over MCP to plan content in the background, check your social calendar and hold posts for human approval before publishing.",
    keywords: ["openai dots social media", "chatgpt dots posting", "socialreins openai dots"],
    method: "MCP connector shared from ChatGPT",
    status:
      "Connect SocialReins as a custom MCP connector in ChatGPT today. The public OpenAI app is in review.",
    about:
      "OpenAI dots are always-on agents in ChatGPT with their own cloud computer and scheduled tasks. They use the plugins and connectors you add in ChatGPT.",
    steps: [
      {
        title: "Connect SocialReins in ChatGPT",
        body: "Open ChatGPT Settings, Connectors, add a custom connector with this address, and sign in to SocialReins.",
        code: SOCIALREINS_MCP,
      },
      {
        title: "Allow the connector for the dot",
        body: "Open the dot, allow the SocialReins connector for it, and keep write actions behind your approval.",
      },
      {
        title: "Give the dot a recurring job",
        body: "Ask it for a weekly plan saved as drafts or scheduled posts in SocialReins.",
      },
    ],
    prompt:
      "Every Monday at 09:00, plan three posts for LinkedIn and X. Check my SocialReins sets, create drafts for my approval, and send me the plan.",
  },
  {
    slug: "claude",
    name: "Claude",
    kind: "Chat assistant",
    headline: "Schedule social media posts with Claude",
    short: "Live in the Claude connector directory",
    intro:
      "SocialReins is an Anthropic MCP connector in the Claude directory and works as a custom connector for self-hosted installs. Add it once in Claude and ask for posts, drafts, approvals and analytics in plain language.",
    seoTitle: "Claude and SocialReins: schedule social posts",
    seoDescription:
      "SocialReins is live in the Claude connector directory. Connect Claude over MCP to draft, schedule and check social media posts with a browser sign-in.",
    keywords: ["claude social media scheduler", "claude connector socialreins", "claude mcp social media"],
    method: "MCP connector, live in the directory",
    status:
      "Approved and published in the Anthropic MCP directory on 2026-12-19 at claude.ai/directory/connectors/socialreins. The SocialReins plugin v0.5.1 is also live in the Claude plugin directory for Claude Code, Cowork and the Claude apps. On SocialReins Cloud it connects to https://brain.socialreins.com/mcp.",
    about:
      "Claude is Anthropic's assistant on the web, desktop and mobile. Connectors let Claude use outside tools with your permission.",
    steps: [
      {
        title: "Add SocialReins in Claude",
        body: "Open Settings, Connectors, choose SocialReins from the Anthropic connector directory, and sign in with your SocialReins account. A custom connector with the address is the fallback for a self-hosted install or if the listing has not appeared yet.",
        code: "https://claude.ai/directory/connectors/socialreins",
      },
      {
        title: "Pick the team and scope",
        body: "Choose the team and decide between Full access and Read only. You can revoke the token later under Developers, API tokens.",
      },
      {
        title: "Ask Claude to plan or publish",
        body: "Claude can list accounts, draft and schedule posts, read analytics and queue the week. Keep a human approving anything that publishes.",
      },
    ],
    prompt:
      "Check my SocialReins accounts and queue, then draft three posts for next week and schedule them in the times that are free.",
  },
  {
    slug: "claude-duet",
    name: "Claude Duet",
    kind: "Always-on Claude preview",
    headline: "Schedule social media posts with Claude Duet",
    short: "Claude's research preview for ongoing work",
    intro:
      "Claude Duet is Anthropic's research preview for ongoing work. It uses connectors added in Claude, so when SocialReins is connected in Claude, Duet can draft, schedule and review posts without taking over your calendar.",
    seoTitle: "Claude Duet and SocialReins: social media posting",
    seoDescription:
      "Claude Duet uses the connectors added in Claude. Connect SocialReins over MCP to draft social posts, keep a calendar and review results in a routine.",
    keywords: ["claude duet social media", "claude duet connectors", "socialreins claude duet"],
    method: "MCP connector through Claude",
    status:
      "Claude Duet is a research preview. SocialReins is live in the Claude connector directory for accounts with access, and SocialReins Cloud connects at https://brain.socialreins.com/mcp.",
    about:
      "Claude Duet is a Claude research preview, open by waitlist, that works on longer tasks and routines with its own workspace.",
    steps: [
      {
        title: "Connect SocialReins in Claude",
        body: "Open Claude Settings, Connectors, add SocialReins from the Anthropic connector directory, and sign in. Duet uses the connectors connected in Claude.",
        code: "https://claude.ai/directory/connectors/socialreins",
      },
      {
        title: "Check Duet can use it",
        body: "Open Claude Duet and ask which connectors it can see. Enable SocialReins for Duet if your account lists connector permissions there.",
      },
      {
        title: "Give Duet a routine",
        body: "Describe the outcome and the approval rule. Keep publishing behind a draft review until you trust the routine.",
      },
    ],
    prompt:
      "Every Friday, check what went out from SocialReins this week, draft next week's posts for review, and schedule only the ones I approve.",
  },
  {
    slug: "claude-cowork",
    name: "Claude Cowork",
    kind: "Claude desktop agent",
    headline: "Schedule social media posts with Claude Cowork",
    short: "Desktop tasks with the SocialReins connector",
    intro:
      "Claude Cowork works on tasks from the Claude desktop app. Install the published SocialReins plugin from the Claude plugin directory or add the Anthropic connector, then Cowork can draft posts, check the queue and schedule a campaign.",
    seoTitle: "Claude Cowork and SocialReins: schedule posts",
    seoDescription:
      "Install the SocialReins plugin from the Claude plugin directory or add the Anthropic connector and schedule social posts from Claude Cowork desktop tasks.",
    keywords: ["claude cowork social media", "claude cowork mcp", "socialreins claude cowork"],
    method: "Claude plugin directory and Anthropic connector",
    status:
      "SocialReins is live in the Claude plugin directory (v0.5.1) and in the Anthropic MCP connector directory for Claude Cowork and the Claude apps.",
    about:
      "Claude Cowork is Anthropic's desktop agent for getting work done across files and connected apps.",
    steps: [
      {
        title: "Install SocialReins in Claude",
        body: "Open the Claude plugin directory or Settings, Connectors, choose SocialReins (v0.5.1, live for Cowork and the Claude apps), and sign in. On Cloud it connects to https://brain.socialreins.com/mcp. For a self-hosted install, add a custom connector with your BRAIN_URL/mcp.",
      },
      {
        title: "Open Cowork",
        body: "Start a Cowork task and ask it to list the SocialReins tools it sees. Approve the connector if Cowork asks.",
      },
      {
        title: "Hand Cowork the campaign",
        body: "Give it the copy, images and dates. Ask it to validate and save drafts first, then schedule after your review.",
      },
    ],
    prompt:
      "Use SocialReins to plan a launch week for LinkedIn, X and Bluesky. Validate each post, save the drafts, and tell me what is waiting for approval.",
  },
  {
    slug: "claude-code",
    name: "Claude Code",
    kind: "Coding agent",
    headline: "Schedule social media posts with Claude Code",
    short: "The official SocialReins plugin",
    intro:
      "The SocialReins Claude Code plugin is published in the Claude plugin directory (v0.5.1). It bundles the MCP connection, a working skill and commands for posting, queues, approvals and analytics. On SocialReins Cloud install it from the directory; the repository marketplace commands remain for manual and self-hosted installs.",
    seoTitle: "Claude Code plugin for SocialReins: schedule posts",
    seoDescription:
      "Install the official SocialReins plugin for Claude Code. It bundles MCP, a posting skill and commands to schedule posts, check queues and review approvals.",
    keywords: ["claude code plugin", "claude code social media", "socialreins claude code"],
    method: "Published Claude Code plugin and MCP",
    status: "Plugin v0.5.1 is live in the Claude plugin directory for Claude Code, Cowork and the Claude apps, and installable from GitHub for self-hosted setup.",
    about:
      "Claude Code is Anthropic's terminal and IDE coding agent. Plugins add skills, commands and MCP servers to a project or your whole setup.",
    steps: [
      {
        title: "Install from the Claude plugin directory",
        body: "Open Claude Code's plugin screen with /plugin, find SocialReins in the Claude plugin directory and install it. It connects to SocialReins Cloud at brain.socialreins.com/mcp. For a self-hosted server or manual setup, add socialreins/socialreins as a marketplace and edit the MCP address to BRAIN_URL/mcp.",
        code: "/plugin",
      },
      {
        title: "Sign in",
        body: "Run /mcp in Claude Code and choose Authenticate. Pick the team and scope in the browser. For a self-hosted server, edit the MCP address in the plugin config to BRAIN_URL/mcp.",
      },
      {
        title: "Ask for the post",
        body: "Claude Code reads the skill, checks your sets, validates the post and uses /socialreins:post, /socialreins:queue, /socialreins:approvals and /socialreins:analytics.",
      },
    ],
    prompt:
      "Turn the release notes in this repo into a LinkedIn post and a three-part X thread, validate them with SocialReins, then schedule them for tomorrow at 09:00.",
  },
  {
    slug: "codex",
    name: "Codex",
    kind: "Coding agent",
    headline: "Schedule social media posts with Codex",
    short: "Portable Agent Plugin and MCP",
    intro:
      "Codex drives SocialReins through the portable Agent Plugin in this repository or a remote MCP server. Install the plugin once and Codex can check accounts, create posts and schedule threads from the terminal or IDE.",
    seoTitle: "Codex and SocialReins: schedule social media posts",
    seoDescription:
      "Connect Codex to SocialReins with the portable Agent Plugin or remote MCP. Validate posts, attach media and schedule social media from the terminal or IDE.",
    keywords: ["codex social media", "codex plugin socialreins", "codex mcp scheduler"],
    method: "Agent Plugin and MCP",
    status:
      "Codex can add the SocialReins repository as a local marketplace today. The OpenAI plugin directory submission is in review.",
    about:
      "Codex is OpenAI's coding agent for the terminal and IDE, with support for plugins, skills and MCP tools.",
    steps: [
      {
        title: "Add the local marketplace",
        body: "Install the portable Agent Plugin from GitHub. It includes the manifest, MCP config, skill and safety notes.",
        code: "codex plugin marketplace add socialreins/socialreins",
      },
      {
        title: "Sign in through MCP",
        body: "On first use, approve the browser sign-in to SocialReins. If your Codex client cannot sign in, put an API token in the Authorization: Bearer header instead.",
        code: SOCIALREINS_MCP,
      },
      {
        title: "Ask Codex to post",
        body: "Point Codex at a file, changelog or screenshot, ask it to validate the post and schedule it when it is ready.",
      },
    ],
    prompt:
      "Read CHANGELOG.md, write a short launch post for X and LinkedIn, attach the screenshot in ./assets, validate both posts with SocialReins and schedule them for 10:00 tomorrow.",
  },
  {
    slug: "cursor",
    name: "Cursor",
    kind: "Coding agent",
    headline: "Schedule social media posts with Cursor",
    short: "Remote MCP in the editor",
    intro:
      "Connect SocialReins to Cursor as a remote MCP server and Cursor's Agent can schedule posts, threads and campaigns while you work in the editor.",
    seoTitle: "Cursor and SocialReins: schedule social media posts",
    seoDescription:
      "Add SocialReins as a remote MCP server in Cursor. Let Cursor's Agent draft, validate and schedule social posts and threads without leaving the editor.",
    keywords: ["cursor mcp social media", "cursor social media scheduler", "socialreins cursor"],
    method: "Remote MCP server",
    status:
      "Add SocialReins as a custom MCP server in Cursor today. The repository root also carries a .cursor-plugin manifest for plugin marketplaces.",
    about:
      "Cursor is an AI code editor whose Agent edits files, runs terminal commands and can call tools from MCP servers.",
    steps: [
      {
        title: "Add the MCP server",
        body: "Open Cursor Settings, MCP, and add a remote server named socialreins with the address. Or put it in .cursor/mcp.json in the project.",
        code: `{"mcpServers":{"socialreins":{"type":"http","url":"${SOCIALREINS_MCP}"}}}`,
      },
      {
        title: "Sign in",
        body: "Reload the server and finish the SocialReins sign-in in your browser. Choose the team and access level, or use an Authorization: Bearer token header if your client cannot open a browser.",
      },
      {
        title: "Ask the Agent to post",
        body: "Tell Cursor Agent what to post and when. It can validate a post first and schedule it without leaving the editor.",
      },
    ],
    prompt:
      "Read the new feature notes in docs/, draft a launch post for LinkedIn and a thread for X, validate them with SocialReins and schedule both for tomorrow at 09:00.",
  },
  {
    slug: "gemini",
    name: "Gemini",
    kind: "CLI and chat assistant",
    headline: "Schedule social media posts with Gemini CLI",
    short: "Gemini CLI extension and MCP",
    intro:
      "The SocialReins Gemini CLI extension bundles a skill, commands and the MCP connection. Gemini CLI signs in with OAuth on first use.",
    seoTitle: "Gemini CLI extension for SocialReins: schedule posts",
    seoDescription:
      "Install the SocialReins extension for Gemini CLI. It adds a skill, commands and MCP so Gemini can validate, schedule and review social media posts.",
    keywords: ["gemini cli extension", "gemini social media scheduler", "socialreins gemini"],
    method: "Gemini CLI extension and MCP",
    status:
      "The extension is installable from the SocialReins repository and listed in the Gemini CLI extensions gallery.",
    about:
      "Gemini CLI is Google's terminal agent. Extensions add context, commands and MCP servers, and Gemini CLI can work with files in your project.",
    steps: [
      {
        title: "Install the extension",
        body: "Install it from GitHub. It registers the fixed SocialReins Cloud MCP address and adds /socialreins:post, /socialreins:queue, /socialreins:approvals and /socialreins:analytics.",
        code: "gemini extensions install https://github.com/socialreins/socialreins",
      },
      {
        title: "Sign in",
        body: "Run a SocialReins command and finish the browser sign-in. The extension points at the fixed Cloud address below. For a self-hosted server, override mcpServers.socialreins.httpUrl in ~/.gemini/settings.json.",
        code: SOCIALREINS_MCP,
      },
      {
        title: "Ask Gemini to post",
        body: "Gemini CLI can upload media, validate and schedule posts, check approvals and read analytics.",
      },
    ],
    prompt:
      "Write a release post with an image for LinkedIn and X, validate both in SocialReins and schedule them for 09:00 tomorrow.",
  },
  {
    slug: "openclaw",
    name: "OpenClaw",
    kind: "Agent gateway",
    headline: "Schedule social media posts with OpenClaw",
    short: "MCP tools for agents behind chat apps",
    intro:
      "OpenClaw connects your chat apps to agents that take actions. Point its agents at the SocialReins MCP server so a message in Telegram, Slack or WhatsApp can become a scheduled post you approve.",
    seoTitle: "OpenClaw and SocialReins: schedule social media posts",
    seoDescription:
      "Connect OpenClaw agents to SocialReins over MCP so chat messages can draft, validate and schedule social posts across nine networks with approval.",
    keywords: ["openclaw social media", "openclaw mcp", "socialreins openclaw"],
    method: "Remote MCP server in your agent setup",
    status:
      "SocialReins has no OpenClaw-specific skill package yet. Use OpenClaw's MCP client support with the address below.",
    about:
      "OpenClaw is an open-source gateway that runs your own AI agents behind chat apps and gives them skills and tools.",
    steps: [
      {
        title: "Add SocialReins to the agent tools",
        body: "In the OpenClaw agent or gateway that runs your social agent, add a remote streamable HTTP MCP server named socialreins with this address.",
        code: SOCIALREINS_MCP,
      },
      {
        title: "Sign in or add a header",
        body: "If OpenClaw can complete OAuth, approve the SocialReins sign-in link. On a headless setup that cannot open a browser, create an API token under Developers, API tokens and send it only in the Authorization: Bearer header.",
      },
      {
        title: "Send a prompt from chat",
        body: "Ask OpenClaw to show your SocialReins accounts, draft a post and schedule it after you approve. Keep publishing behind confirmation.",
      },
    ],
    prompt:
      "Check my SocialReins accounts, draft next week's posts, and send them to me here for approval before scheduling anything.",
  },
  {
    slug: "hermes-agent",
    name: "Hermes Agent",
    kind: "Open agent runtime",
    headline: "Schedule social media posts with Hermes Agent",
    short: "Remote MCP from the terminal or chat",
    intro:
      "Hermes Agent can call SocialReins over MCP when your Hermes setup has MCP servers enabled. Add the remote server once, sign in, and let Hermes draft and schedule posts from the terminal or a chat app.",
    seoTitle: "Hermes Agent and SocialReins: schedule social posts",
    seoDescription:
      "Connect Hermes Agent to SocialReins over MCP. Add the remote server once and let Hermes draft, validate and schedule social media posts for approval.",
    keywords: ["hermes agent social media", "hermes agent mcp", "socialreins hermes"],
    method: "Remote MCP server",
    status:
      "SocialReins has no Hermes-specific skill package yet. Use the MCP client path on your Hermes build.",
    about:
      "Hermes Agent is Nous Research's open agent that runs on your machine or server and can be reached from the terminal, Telegram and Discord.",
    steps: [
      {
        title: "Add the MCP server",
        body: "In Hermes Agent's MCP configuration, add a remote streamable HTTP server named socialreins with the address below.",
        code: SOCIALREINS_MCP,
      },
      {
        title: "Sign in",
        body: "Approve the SocialReins browser sign-in, or for a headless server create an API token and send it in the Authorization: Bearer header.",
      },
      {
        title: "Ask Hermes to post",
        body: "Tell Hermes the post, the networks and the time. Ask it to validate before creating and to report the IDs it scheduled.",
      },
    ],
    prompt:
      "Use SocialReins to draft a short post for X and LinkedIn about today's release, validate it, and schedule it for 14:00.",
  },
  {
    slug: "grok-bot",
    name: "Grok Bot",
    kind: "Always-on assistant",
    headline: "Schedule social media posts with Grok Bot",
    short: "Remote MCP for xAI cloud Bots",
    intro:
      "Grok Bot runs always-on agents on their own cloud computer. Add SocialReins as a remote MCP connector where your Grok Bot workspace allows custom MCP servers, then give the Bot a posting routine with approvals.",
    seoTitle: "Grok Bot and SocialReins: schedule social media posts",
    seoDescription:
      "Connect Grok Bot to SocialReins over MCP for always-on posting routines. Let a Bot draft and schedule social posts while you approve each change.",
    keywords: ["grok bot social media", "grok bot mcp", "socialreins grok bot"],
    method: "Remote MCP server",
    status:
      "The SocialReins Grok Build plugin files are ready in this repository; the Grok Marketplace application is pending. SocialReins has no separate Grok Bot marketplace plugin yet.",
    about:
      "Grok Bot is xAI's cloud agent that follows routines and asks for approval before changing outside systems.",
    steps: [
      {
        title: "Add a custom MCP connector",
        body: "Open your Grok Bot workspace settings and add a remote MCP server named socialreins with this address. Use your own BRAIN_URL/mcp when self-hosted.",
        code: SOCIALREINS_MCP,
      },
      {
        title: "Sign in and choose a scope",
        body: "Approve the browser sign-in to SocialReins. Keep the token in the Authorization header only if the Bot cannot do OAuth.",
      },
      {
        title: "Give the Bot a routine",
        body: "Give it a weekly or daily posting job. Ask it to validate posts and send them to you for approval before scheduling.",
      },
    ],
    prompt:
      "Every weekday at 09:00, review my SocialReins queue, draft one new post from my saved ideas, and send it to me for approval before scheduling.",
  },
  {
    slug: "grok-build",
    name: "Grok Build",
    kind: "Coding agent",
    headline: "Schedule social media posts with Grok Build",
    short: "Grok Build plugin files in this repository",
    intro:
      "The SocialReins Grok Build plugin adds the MCP connection, rules, a skill and logo to Grok Build. The manifest sits at the repository root with a fixed Cloud MCP address.",
    seoTitle: "Grok Build plugin for SocialReins: schedule posts",
    seoDescription:
      "Install the SocialReins plugin for Grok Build from this repository. It adds MCP, rules and a skill for validating and scheduling social media posts.",
    keywords: ["grok build plugin", "grok build social media", "socialreins grok build"],
    method: "Grok Build plugin and MCP",
    status:
      "Plugin files are in this repository. The Grok Marketplace application was resubmitted on 2026-12-19 with the root manifest and fixed MCP URL; review is pending.",
    about:
      "Grok Build is xAI's terminal and IDE agent for building and running multi-step work with plugins, skills and MCP.",
    steps: [
      {
        title: "Install the plugin locally",
        body: "Copy plugins/grok to ~/.cursor/plugins/local/socialreins, reload Grok Build and enable it under Customize. For a self-hosted install, change the MCP address in mcp.json to BRAIN_URL/mcp.",
        code: "cp -R plugins/grok ~/.cursor/plugins/local/socialreins",
      },
      {
        title: "Sign in",
        body: "Grok Build opens the SocialReins browser sign-in on first use. The plugin points at the fixed Cloud address below. Pick the team and Full access or Read only.",
        code: SOCIALREINS_MCP,
      },
      {
        title: "Ask Grok Build to post",
        body: "Ask for a post or thread, let it validate with SocialReins, and schedule when the copy is right.",
      },
    ],
    prompt:
      "Draft a release thread for X from this changelog, validate it with SocialReins, and schedule it for tomorrow at 10:00.",
  },
  {
    slug: "deepseek",
    name: "DeepSeek",
    kind: "Assistant and coding agent",
    headline: "Schedule social media posts with DeepSeek",
    short: "Connect through an MCP-capable client",
    intro:
      "DeepSeek agents that can call remote MCP tools can use SocialReins with the same address as any other MCP client. Copy the connect prompt or add the server directly, then ask for posts and approvals.",
    seoTitle: "DeepSeek and SocialReins: schedule social media posts",
    seoDescription:
      "Connect a DeepSeek client that supports remote MCP to SocialReins. It can list accounts, draft posts, validate copy and schedule them for your approval.",
    keywords: ["deepseek social media", "deepseek mcp", "socialreins deepseek"],
    method: "MCP connector",
    status:
      "SocialReins has no DeepSeek-specific plugin. Use any MCP-capable DeepSeek client with the address below.",
    about: "DeepSeek is an AI assistant and coding model used in chat and developer tools.",
    steps: [
      {
        title: "Add a remote MCP server",
        body: "Open the MCP or tool settings of the DeepSeek client you use and add a streamable HTTP server named socialreins with the address.",
        code: SOCIALREINS_MCP,
      },
      {
        title: "Sign in",
        body: "Complete the SocialReins OAuth sign-in if the client supports it. If it only takes headers, create an API token under Developers, API tokens and add Authorization: Bearer with the token.",
      },
      {
        title: "Ask for the post",
        body: "Ask DeepSeek to list your sets, validate the copy and schedule it. Keep a human review before publishing.",
      },
    ],
    prompt:
      "Connect to my SocialReins account, list my connected sets, and draft three LinkedIn posts for next week as drafts I can review.",
  },
  {
    slug: "kimi-k3",
    name: "Kimi K3",
    kind: "Assistant and coding agent",
    headline: "Schedule social media posts with Kimi K3",
    short: "Remote MCP in Kimi Code and chat",
    intro:
      "Kimi Code and MCP-capable Kimi clients can call SocialReins over MCP. Add the server once, then let Kimi plan a week, validate posts and schedule them.",
    seoTitle: "Kimi K3 and SocialReins: schedule social media posts",
    seoDescription:
      "Use Kimi K3 with SocialReins over MCP. Add the remote server in Kimi Code or chat, plan a week of posts, validate them and schedule with approval.",
    keywords: ["kimi k3 social media", "kimi mcp", "socialreins kimi"],
    method: "MCP connector",
    status:
      "SocialReins works as a remote MCP server in Kimi clients that support custom MCP servers. There is no separate Kimi marketplace listing yet.",
    about:
      "Kimi K3 is Moonshot's model for long multi-step work, available in Kimi chat and Kimi Code CLI.",
    steps: [
      {
        title: "Add SocialReins as an MCP server",
        body: "In Kimi Code or your Kimi client's MCP configuration, add a remote streamable HTTP server named socialreins with the address below.",
        code: SOCIALREINS_MCP,
      },
      {
        title: "Sign in",
        body: "Approve the SocialReins sign-in in the browser, or attach an API token in the Authorization: Bearer header when the client cannot sign in.",
      },
      {
        title: "Give Kimi the job",
        body: "Ask for a post, thread or weekly calendar. Kimi can read your sets, validate and schedule posts and report the IDs.",
      },
    ],
    prompt:
      "Plan a week of posts for X and LinkedIn from my recent notes, validate each one in SocialReins, and save them as drafts for my review.",
  },
  {
    slug: "muse",
    name: "Muse",
    kind: "Meta assistant",
    headline: "Schedule social media posts with Meta Muse",
    short: "Add the MCP connector from the chat",
    intro:
      "Meta Muse can connect to SocialReins from the chat: send it the setup prompt and it can add the custom MCP connector, sign in and start scheduling posts.",
    seoTitle: "Meta Muse and SocialReins: schedule social media posts",
    seoDescription:
      "Connect Meta Muse to SocialReins by sending the custom MCP connector prompt in chat, approve the sign-in, then draft and schedule posts from Muse.",
    keywords: ["meta muse social media", "muse mcp connector", "socialreins muse"],
    method: "MCP connector added by chat prompt",
    status:
      "SocialReins is not in a Muse connector directory. Add it as a custom MCP connector by asking Muse.",
    about:
      "Meta Muse AI is Meta's assistant with custom connectors and saved skills. Some setup happens in conversation rather than a settings page.",
    steps: [
      {
        title: "Send Muse the connect prompt",
        body: "Paste this prompt into Muse. It tells Muse to add a custom MCP connector named SocialReins with the Cloud address and to open the sign-in link for you.",
        code: SOCIALREINS_CONNECT_PROMPT,
      },
      {
        title: "Approve the sign-in",
        body: "Open the sign-in link Muse sends, choose the team and Full access or Read only, and allow access.",
      },
      {
        title: "Ask Muse to post",
        body: "Describe the post and the date in plain language. Muse calls SocialReins tools and can save drafts for approval.",
      },
    ],
    prompt:
      "Check my SocialReins accounts, write a post for LinkedIn and X about this week's update, and schedule them for Thursday at 10:00.",
  },
  {
    slug: "manus",
    name: "Manus",
    kind: "General agent",
    headline: "Schedule social media posts with Manus",
    short: "Remote MCP connector for multi-step tasks",
    intro:
      "Manus finishes multi-step tasks. Give it the SocialReins MCP connector and it can research a topic, write versions for each network, attach media and schedule the posts.",
    seoTitle: "Manus and SocialReins: schedule social media posts",
    seoDescription:
      "Connect Manus to SocialReins over MCP so a task can research, write posts for each network, validate them and schedule them with your approval.",
    keywords: ["manus social media", "manus mcp connector", "socialreins manus"],
    method: "Remote MCP connector",
    status:
      "SocialReins is not listed in Manus's connector directory yet. Add a custom MCP connector where your Manus plan offers one, or use the connect prompt.",
    about:
      "Manus is a general AI agent that plans and completes tasks, with connectors and tools for outside apps.",
    steps: [
      {
        title: "Add a custom MCP connector",
        body: "In Manus, open connectors or settings and add a remote MCP server named socialreins with the address. Complete the OAuth sign-in. If Manus asks for a key, paste an API token from SocialReins as the Authorization header value, not in the URL.",
        code: SOCIALREINS_MCP,
      },
      {
        title: "Sign in with the right team",
        body: "Choose the SocialReins team and access level. Manus only reaches the accounts connected to that team.",
      },
      {
        title: "Give Manus a task",
        body: "Ask for the research, the drafts and the schedule. Ask Manus to validate posts before creating them.",
      },
    ],
    prompt:
      "Research this week's product update, write one post each for LinkedIn, X and Bluesky, validate them in SocialReins, and schedule them for tomorrow at 09:00.",
  },
  {
    slug: "cue",
    name: "Cue",
    kind: "Agent workspace",
    headline: "Schedule social media posts with Cue",
    short: "Give a Cue agent the MCP connection",
    intro:
      "Cue agents take responsibilities and routines. Connect SocialReins over MCP and give one Cue agent the job of planning, drafting and scheduling your posts within the rules you set.",
    seoTitle: "Cue by Manus and SocialReins: schedule social posts",
    seoDescription:
      "Connect Cue agents to SocialReins over MCP. Give one agent the social media responsibility, set a routine and keep publishing behind approval.",
    keywords: ["cue social media", "cue manus mcp", "socialreins cue"],
    method: "Remote MCP connector",
    status:
      "SocialReins is not listed in Cue's connector directory yet. Use a custom MCP server where Cue offers one, or the connect prompt.",
    about:
      "Cue by Manus is an agent workspace where agents have their own identities, routines and connectors.",
    steps: [
      {
        title: "Connect SocialReins to Cue",
        body: "Open Cue's connector settings and add a custom remote MCP server named socialreins with the address. Complete the SocialReins sign-in or add an API token in the Authorization header.",
        code: SOCIALREINS_MCP,
      },
      {
        title: "Assign the social media responsibility",
        body: "Give a Cue agent the responsibility for your channels and tell it to use SocialReins for every post, draft and calendar check.",
      },
      {
        title: "Set the routine and approvals",
        body: "Create a weekly routine, keep publishing behind approval, and ask the agent to report scheduled post IDs.",
      },
    ],
    prompt:
      "Every weekday morning, review my SocialReins queue, draft a post for LinkedIn and X, and send it to me for approval before scheduling.",
  },
  {
    slug: "rakazo",
    name: "Rakazo",
    kind: "Always-on agent platform",
    headline: "Schedule social media posts with Rakazo",
    short: "Bots with routines and MCP tools",
    intro:
      "Rakazo bots run on their own computer and follow routines. Add SocialReins as a remote MCP connector and let a Rakazo bot draft, schedule and report on posts while you approve.",
    seoTitle: "Rakazo and SocialReins: schedule social media posts",
    seoDescription:
      "Connect a Rakazo bot to SocialReins over MCP. Give it a posting routine, let it validate and schedule social posts, and keep approval in your hands.",
    keywords: ["rakazo social media", "rakazo mcp", "socialreins rakazo"],
    method: "Remote MCP connector",
    status:
      "SocialReins is not in Rakazo's integration directory yet. Add a custom MCP connector if your Rakazo workspace allows one, or copy the connect prompt.",
    about:
      "Rakazo by Inbox Zero builds hosted bots with memory, routines and connectors for ongoing work.",
    steps: [
      {
        title: "Add a custom connector",
        body: "In Rakazo, open Integrations or connector settings and add a remote MCP server named socialreins with the address. Sign in to SocialReins with OAuth if supported, or use an API token in the Authorization: Bearer header.",
        code: SOCIALREINS_MCP,
      },
      {
        title: "Give the bot the job",
        body: "Tell the Rakazo bot it owns social scheduling through SocialReins and should validate posts before creating them.",
      },
      {
        title: "Give it a trigger",
        body: "Run it from chat, a schedule or a webhook. Ask for draft links and post IDs in its report.",
      },
    ],
    prompt:
      "Each weekday at 09:30, check my SocialReins calendar, draft one post for X and LinkedIn, send it to me for approval, and schedule the approved version.",
  },
  {
    slug: "perplexity-computer",
    name: "Perplexity Computer",
    kind: "General agent",
    headline: "Schedule social media posts with Perplexity Computer",
    short: "Custom remote MCP connector in Perplexity",
    intro:
      "Perplexity Computer breaks a task into subtasks. Add SocialReins as a custom remote MCP connector in Perplexity and Computer can plan, draft and schedule a campaign with approval.",
    seoTitle: "Perplexity Computer and SocialReins: schedule posts",
    seoDescription:
      "Add SocialReins as a custom remote MCP connector in Perplexity and let Computer plan, draft and schedule a social campaign with your approval.",
    keywords: ["perplexity computer social media", "perplexity mcp connector", "socialreins perplexity"],
    method: "Remote MCP connector",
    status:
      "Add SocialReins as a custom remote MCP connector in Perplexity settings. No SocialReins-specific Perplexity integration is required.",
    about:
      "Perplexity Computer is Perplexity's agent that plans and completes longer tasks across tools.",
    steps: [
      {
        title: "Add the connector",
        body: "In Perplexity settings, open Connectors and add a custom remote MCP server named socialreins with this address.",
        code: SOCIALREINS_MCP,
      },
      {
        title: "Sign in",
        body: "Finish the SocialReins sign-in in the browser and choose the team and access level. If OAuth is unavailable, use an API token in the Authorization header.",
      },
      {
        title: "Give Computer a campaign",
        body: "Describe the campaign and dates. Computer can list accounts, validate posts, schedule them and read analytics.",
      },
    ],
    prompt:
      "Plan a three-day launch campaign for LinkedIn, X and Bluesky. Use SocialReins to validate and save drafts, then schedule them for 09:00 each day after I approve.",
  },
  {
    slug: "nanoclaw",
    name: "nanoclaw",
    kind: "Container agent runtime",
    headline: "Schedule social media posts with nanoclaw",
    short: "Remote MCP inside the container",
    intro:
      "nanoclaw runs agents in containers that you can message from chat. Give the agent in the container access to the SocialReins MCP server, then a chat message can become a scheduled post.",
    seoTitle: "nanoclaw and SocialReins: schedule social media posts",
    seoDescription:
      "Connect nanoclaw agents to SocialReins over MCP. Add the remote server to the container, sign in or use a scoped token, and schedule posts from chat.",
    keywords: ["nanoclaw social media", "nanoclaw mcp", "socialreins nanoclaw"],
    method: "Remote MCP server inside the container",
    status:
      "SocialReins has no nanoclaw-specific skill package yet. Use the container agent's MCP client with the address below.",
    about:
      "nanoclaw is an MIT-licensed open-source agent runtime that runs each group in its own container with memory and chat integrations.",
    steps: [
      {
        title: "Add the MCP server to the container",
        body: "In the nanoclaw group or agent configuration, add a remote MCP server named socialreins with the address. Skip the server if your container cannot reach the network.",
        code: SOCIALREINS_MCP,
      },
      {
        title: "Sign in or set the header",
        body: "Complete OAuth if the agent can open a browser. In a headless container, create an API token in SocialReins and add it as an Authorization: Bearer header in the MCP config.",
      },
      {
        title: "Message the agent",
        body: "Ask it to list your SocialReins sets, draft a post and schedule it after approval. SocialReins publishes at the scheduled time.",
      },
    ],
    prompt:
      "Check my SocialReins accounts and draft a short update for X and LinkedIn. Send it to me here before scheduling it for tomorrow at 10:00.",
  },
  {
    slug: "paperclip",
    name: "Paperclip",
    kind: "Agent team orchestration",
    headline: "Schedule social media posts with Paperclip",
    short: "MCP tools for agent teams and approvals",
    intro:
      "Paperclip coordinates teams of agents. Add the SocialReins MCP server to the agents that handle content and scheduling, and a task can move from draft to review to a scheduled post.",
    seoTitle: "Paperclip and SocialReins: schedule social media posts",
    seoDescription:
      "Connect Paperclip agent teams to SocialReins over MCP. Give content and publishing agents scoped tools, validate drafts and schedule posts after approval.",
    keywords: ["paperclip social media", "paperclip mcp", "socialreins paperclip"],
    method: "Remote MCP server for agent teams",
    status:
      "SocialReins has no Paperclip-specific skill package yet. Use MCP for agents that support it, and keep approval gates in Paperclip.",
    about:
      "Paperclip is an open-source orchestration platform for AI agent teams, with goals, budgets, approvals and handoffs.",
    steps: [
      {
        title: "Add SocialReins to the publishing agents",
        body: "In the Paperclip tool or MCP settings for the agents that post, add a remote MCP server named socialreins with the address.",
        code: SOCIALREINS_MCP,
      },
      {
        title: "Give each agent a narrow scope",
        body: "Use a Read only SocialReins token for research and review agents, and a Full access token only for the publishing agent that calls create-post.",
      },
      {
        title: "Define the approval flow",
        body: "Have the content agent validate drafts, the review agent approve them, and the publishing agent schedule them. Check the scheduled IDs in SocialReins.",
      },
    ],
    prompt:
      "Draft one post each for LinkedIn and X from the launch brief, validate them with SocialReins, wait for my approval, then schedule them for Thursday at 09:00.",
  },
  {
    slug: "mcp-server",
    name: "MCP Server",
    kind: "Server",
    headline: "The SocialReins MCP server for AI agents",
    short: "One remote MCP server for every assistant",
    intro:
      "One remote MCP server connects any compatible AI agent to SocialReins. Add the address, sign in through OAuth, and the agent can list accounts, validate and schedule posts, manage the queue and read analytics.",
    seoTitle: "MCP server for social media: connect AI agents",
    seoDescription:
      "Use the SocialReins MCP server to connect Claude, ChatGPT, Cursor, Codex and any MCP client. One address with OAuth sign-in for social media posting.",
    keywords: ["social media mcp server", "socialreins mcp", "mcp social media scheduler"],
    method: "MCP server, streamable HTTP",
    status:
      "Live on SocialReins Cloud at brain.socialreins.com/mcp. Self-hosted installs use BRAIN_URL/mcp. The server publishes 34 tools.",
    about:
      "Model Context Protocol is the open standard that lets assistants use outside tools. SocialReins speaks streamable HTTP MCP and supports OAuth Dynamic Client Registration.",
    steps: [
      {
        title: "Add the server address",
        body: "Add a remote MCP server named socialreins with this address in Claude, ChatGPT, Cursor, Codex, VS Code, Windsurf or any MCP client that supports streamable HTTP.",
        code: SOCIALREINS_MCP,
      },
      {
        title: "Sign in with OAuth",
        body: "When the client opens SocialReins, sign in, pick the team and choose Full access or Read only. No key goes in the address.",
      },
      {
        title: "Use a token header only when needed",
        body: "For a client that cannot open a browser, create an API token under Developers, API tokens and send it as Authorization: Bearer. Never put the token in the address.",
      },
    ],
    prompt: SOCIALREINS_CONNECT_PROMPT,
  },
  {
    slug: "ai-agents-cli",
    name: "AI Agents CLI",
    kind: "Plugins and skills",
    headline: "Install SocialReins for AI agents on the command line",
    short: "Plugins, skills and MCP for coding agents",
    intro:
      "Coding and always-on agents get the most from SocialReins with a plugin or skill that teaches them the safe workflow. Use the official Claude Code plugin, the portable Agent Plugin for Codex and other agents, or the plain MCP server.",
    seoTitle: "AI agents CLI and plugins for SocialReins",
    seoDescription:
      "Install SocialReins for coding and command-line agents: the Claude Code plugin, portable Agent Plugin for Codex, Gemini CLI extension and remote MCP setup.",
    keywords: ["ai agents cli", "social media agent plugin", "socialreins cli"],
    method: "Plugins, skill and MCP",
    status:
      "Claude Code plugin live. Gemini CLI extension listed. Codex portable Agent Plugin in this repository. OpenAI and Grok marketplace reviews pending.",
    about:
      "AI Agents CLI covers the terminal agents that install plugins or skills, including Claude Code, Codex, Cursor, Gemini CLI and Grok Build.",
    steps: [
      {
        title: "Claude Code",
        body: "Install the plugin from the SocialReins marketplace.",
        code: "claude plugin marketplace add socialreins/socialreins\nclaude plugin install socialreins@socialreins",
      },
      {
        title: "Codex and other portable plugin agents",
        body: "Add this repository as a local marketplace or point the agent at plugins/agent/skills/socialreins/SKILL.md. The package includes the MCP config using OAuth.",
        code: "codex plugin marketplace add socialreins/socialreins",
      },
      {
        title: "Gemini CLI",
        body: "Install the extension from GitHub and sign in on first use.",
        code: "gemini extensions install https://github.com/socialreins/socialreins",
      },
      {
        title: "Any other agent",
        body: "Add the MCP server directly or hand the agent the connect prompt from /docs/mcp.",
        code: SOCIALREINS_MCP,
      },
    ],
    prompt:
      "Read my SocialReins connection and list my sets. Use validate_only before creating any post, and confirm with me before changing or removing a post.",
  },
];

export const aiAgent = (slug: string) => aiAgents.find((a) => a.slug === slug);

export const AI_AGENTS_PATH = "/ai-agents";
