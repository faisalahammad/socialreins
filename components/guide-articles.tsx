import Link from "next/link";
import type { ReactNode } from "react";

const link = "font-bold underline decoration-signal decoration-2 underline-offset-4 hover:text-signal-deep";
const C = ({ children }: { children: ReactNode }) => (
  <code className="rounded bg-ink/5 px-1 py-0.5 font-mono text-[0.9em] [overflow-wrap:anywhere]">{children}</code>
);

// The bodies of the guides. One component per article, so the page files stay as small as the compare pages.
// Every article links to at least two product pages and to another guide; the frame adds two more at the end.

export function ScheduleSeveral() {
  return (
    <>
      <p>
        A post in SocialReins is not nine separate drafts. You choose the accounts, write the text once, then adjust it
        for the networks that need something different. The scheduling, the calendar and the result are all one post.
        That is the point of the tool, and it is also where the details matter.
      </p>

      <h2>One post, one set of accounts</h2>
      <p>
        Accounts are grouped into a set, such as one brand or one client. Every team starts with a set holding every
        account, named All sets until you rename it. Open Sets to add another and choose which accounts belong to it.
        The set picked in the top bar decides what the queue, the calendar, Posts and Analytics show.
      </p>
      <p>
        A post sent to several accounts in a set stays one post. Posts lists it once, the calendar draws it once,
        analytics counts it once, and <strong>Take down all</strong> removes it from every network in one step. TikTok is
        the exception: it has no delete through another app, so that copy is deleted in the TikTok app. Accounts on
        different networks can share a post; accounts in different sets cannot.
      </p>

      <h2>The flow, step by step</h2>
      <ol>
        <li>
          Open Accounts and connect the networks you will post to. Bluesky asks for your handle and an app password.
          The others send you to the network to sign in and approve, and Facebook and Instagram connect together.
        </li>
        <li>Pick the set in the top bar, so the post, the queue and the calendar agree.</li>
        <li>Open Posts and choose New post.</li>
        <li>
          Under <strong>Post to</strong>, tick the networks. With two or more ticked, each one gets its own tab.
        </li>
        <li>
          Write the base text and add the media. Then open each network&apos;s tab for a different caption, different
          images or a video, and any first comment or thread that network allows.
        </li>
        <li>
          Choose a time, <strong>Publish now</strong>, or <strong>Add to queue</strong>. The Repeat control beside the
          time handles a daily, weekly or monthly repeat, except on TikTok.
        </li>
      </ol>
      <p>
        The queue is a set&apos;s weekly time slots, so a queued post takes the next free one and you never pick a time by
        hand. Calendar shows every scheduled post by day, and you can drag one to another day or move it with its own
        button. The <Link href="/docs/self-hosted/use#queue" className={link}>Use guide</Link> walks through the queue
        if you have not set it up yet.
      </p>

      <h2>What each network asks for</h2>
      <p>
        Networks are not interchangeable, and the tool cannot pretend otherwise. The{" "}
        <Link href="/post-types" className={link}>
          post types page
        </Link>{" "}
        is the full table. The points that most often surprise people:
      </p>
      <ul>
        <li>
          <strong>Instagram</strong> takes no text-only post: it needs at least one image or video. A carousel can hold
          up to 20 items.
        </li>
        <li>
          <strong>YouTube</strong> takes a video only, and the first line of your text is the title, which has to fit
          in 100 characters.
        </li>
        <li>
          <strong>TikTok</strong> takes one video or a set of photos. Every post carries privacy and disclosure
          choices that a person confirms, so TikTok is not posted from a CSV file, cannot repeat, and is not offered
          for feeds.
        </li>
        <li>
          <strong>Pinterest</strong> needs a board on the account. Set a default board in the account&apos;s settings, or
          pick one on the pin. A pin is one to five images, or one video.
        </li>
        <li>
          <strong>X</strong> counts a link as 23 characters and some characters as two, and it has no first comment
          through the API, so put the follow-up in the post or use a public reply in an automation.
        </li>
        <li>
          <strong>Bluesky</strong> gives you 300 characters, <strong>Threads</strong> 500 and{" "}
          <strong>LinkedIn</strong> 3,000. Threads and X take a thread; LinkedIn and Facebook Pages do not.
        </li>
      </ul>

      <h2>Where a scheduled post can still stop</h2>
      <p>
        A scheduled post is a promise to try, not a guarantee. Each network can refuse at the moment it publishes: a
        media link that only your browser can open, a connection whose token expired, a file type it does not accept,
        or a permission the app no longer holds. SocialReins records a result for each account. One refusal does not
        hold back the others, and the post&apos;s page shows the reason for the account that failed.
      </p>
      <p>
        Two checks save most of these surprises. First, open every media link in a private browser window before you
        schedule the post: if it asks you to sign in, the network cannot fetch it either. Second, look at Accounts now
        and then. An account whose token ends within seven days is marked, and reconnecting takes a minute, while a
        post that fails at 9am takes the rest of the morning.
      </p>
      <p>
        If the team requires approvals, a member&apos;s scheduled post is also held until an owner or admin approves it.
        That is a separate step from publishing, and it is covered in{" "}
        <Link href="/guides/social-media-approval-workflow" className={link}>
          the approvals guide
        </Link>
        .
      </p>

      <h2>Give each network its own wording</h2>
      <p>
        Cross-posting the same paragraph everywhere usually reads badly somewhere. A 300-character Bluesky post is a
        different shape from a LinkedIn paragraph, and an Instagram caption has to carry the media rather than repeat
        the text on it. Use the base tab for the idea, then spend two minutes in each tab: cut the text for Bluesky
        and X, add the link to the first comment on Instagram or Facebook, and give YouTube a title that works as a
        title.
      </p>
      <p>
        The per-network tabs also solve a practical problem: the same image may be fine on three networks and wrong for
        a fourth. Changing media on one tab leaves the others alone, so a post can go to nine networks without looking
        copy-pasted. If you are planning a whole week at once,{" "}
        <Link href="/guides/posting-cadence-small-team" className={link}>
          the cadence guide
        </Link>{" "}
        shows how to batch the writing and keep the queue full.
      </p>

      <h2>When one post is the wrong shape</h2>
      <p>
        One post to several networks is right for an announcement where the message is the same and the format can
        flex. It is wrong when the accounts belong to different clients or audiences and the text has to make a
        different argument. In that case use a set per client and a separate post for each, even if the media is the
        same. The calendar will still show both.
      </p>
      <p>
        To take a published post down, open it and choose <strong>Take down all</strong>. It comes down from each
        network and stays in SocialReins, marked as taken down. TikTok has no delete through another app, so that one
        has to be deleted in the TikTok app itself.
      </p>
      <p>
        None of this needs a special plan: scheduling, sets, per-network captions and taking a post down are in the
        free self-hosted version. The{" "}
        <Link href="/features" className={link}>
          features page
        </Link>{" "}
        lists the rest.
      </p>
    </>
  );
}

export function ApprovalWorkflow() {
  return (
    <>
      <p>
        An approval step is worth having when more than one person writes for an account, and it is a tax on every post
        when it is set up badly. SocialReins keeps the feature deliberately small: one switch, three roles, and one
        decision per post. This guide covers exactly what happens, then a rhythm that keeps the queue moving.
      </p>

      <h2>Who can do what</h2>
      <p>
        A team has three roles. An <strong>owner</strong> can do everything, including managing the team and its
        settings. An <strong>admin</strong> can do the same day-to-day work, including approving posts. A{" "}
        <strong>member</strong> writes and schedules posts but cannot approve them. People are invited to a role from
        the Team page, and the role is shown beside each person&apos;s name.
      </p>
      <p>
        The approval feature lives under Publishing rules, Approvals, so it is a team-wide setting rather than a setting per set or per
        network. That matches how small teams usually work: one rule for everyone, rather than a matrix someone has to
        remember.
      </p>

      <h2>Turn it on</h2>
      <ol>
        <li>Open Team as an owner or admin.</li>
        <li>
          Under Approvals, tick &quot;Members&apos; posts need an owner or admin to approve them before they go out&quot;.
        </li>
        <li>That is it. Posts by owners and admins continue to go out as before.</li>
      </ol>
      <p>
        From then on, a member&apos;s scheduled post is held for a decision, and posts by owners and admins continue to
        go out as before. A draft that a member saves is still a draft: approvals are about a post that is ready to go
        out, not about saving work in progress. The{" "}
        <Link href="/docs/self-hosted/use#approvals" className={link}>
          Use guide
        </Link>{" "}
        covers the same switch in the app.
      </p>

      <h2>What the author sees</h2>
      <p>
        A member&apos;s scheduled post is held and shows <strong>Needs approval</strong> in Posts. On the post&apos;s own page
        the approval banner repeats the state, and <strong>Publish now</strong> stays disabled until an owner or admin
        approves it. On the calendar the post&apos;s dot is hollow, so a glance at the month shows what is waiting.
      </p>
      <p>
        If the reviewer asks for changes, the post shows <strong>Changes requested</strong> with the note that came
        with the decision. The author can edit the post and schedule it again. The note stays with the post, which is
        more useful than a chat message that scrolls away: the next person to open the post can see what was wrong.
      </p>

      <h2>What the reviewer sees</h2>
      <p>
        While the team requires approval, Posts gains Approval filter chips, including <strong>Needs approval</strong>{" "}
        and <strong>Changes requested</strong>. The chips filter in the browser, so switching between them is instant.
        Owners and admins also see the waiting posts on Home, in the Needs attention card, which is where a reviewer
        who opens the app in the morning will look first.
      </p>
      <p>
        Opening a waiting post shows the approval banner with two actions: <strong>Approve</strong>, or{" "}
        <strong>Request changes</strong> with a note of up to 500 characters. Approving a scheduled post lets it go
        out at its time. Requesting changes does not delete it; it records the decision and the note for the author.
        The same two actions are on the post&apos;s row in Posts, so a reviewer can clear a small batch without opening
        each one.
      </p>

      <h2>A rhythm that does not stall</h2>
      <p>
        The feature cannot decide who reviews or when, so the team has to. This part is our opinion, drawn from
        running small accounts, not a benchmark:
      </p>
      <ul>
        <li>
          <strong>Name one reviewer for the week.</strong> &quot;Whoever is around&quot; means the post waits until someone
          notices, and the author cannot plan around that.
        </li>
        <li>
          <strong>Review twice a day, at fixed times.</strong> A short morning pass and a short afternoon pass are
          easier to keep than a promise to look constantly, and the author learns when to expect a decision.
        </li>
        <li>
          <strong>Schedule one queue slot ahead.</strong> If the post is due at 9am and the review happens at 10am,
          the queue is already late. Writing a day ahead costs less than moving the slot.
        </li>
        <li>
          <strong>Make the note concrete.</strong> &quot;Change the second line, the claim needs a link&quot; is a decision.
          &quot;Not sure&quot; is a conversation that will happen twice.
        </li>
        <li>
          <strong>Let owners and admins skip the step.</strong> They already carry the responsibility, and their posts
          are not held. Keep the review for the people who asked for it.
        </li>
      </ul>
      <p>
        A simple weekly shape for a team of three: the writer fills the queue on Monday, the reviewer clears it on
        Monday afternoon, and the posts go out through the week. The inbox owner answers replies as they arrive. That
        is one review window, not a daily meeting.
      </p>
      <p>
        A reviewer needs three checks and no more: does the post say something the account can stand behind, does the
        media open for someone who is not signed in, and is the link or the handle right. Everything else is taste,
        and taste is better discussed on the draft than used to hold a queue. If a post fails one of the checks, the
        note should name it, so the author can fix it once and send it back.
      </p>

      <h2>What it does not do</h2>
      <ul>
        <li>There is no second approval step and no approval chain. One owner or admin decides.</li>
        <li>There is no outside reviewer role. Everyone who decides is a member of the team.</li>
        <li>Approval is not per network and not per set. One switch covers the team.</li>
        <li>Owners and admins are never held, even when the switch is on.</li>
        <li>Drafts are not held. A draft is not going out, so there is nothing to approve yet.</li>
      </ul>
      <p>
        If any of those limits is the deciding factor, it is better to know now than to discover it during a launch
        week. The{" "}
        <Link href="/features#team" className={link}>
          Team features
        </Link>{" "}
        list the same ground in one place.
      </p>

      <h2>Set it up before you need it</h2>
      <p>
        Turning approvals on after a mistake is common, and it works, but the team then learns the rule during a busy
        week. If you already know that a second person will write for the account, turn it on while the queue is
        small. The same advice applies to the queue itself:{" "}
        <Link href="/guides/schedule-post-to-several-networks" className={link}>
          schedule a post to several networks
        </Link>{" "}
        is easier to review when each network has its own tab filled in properly.
      </p>
    </>
  );
}

export function SelfHosting() {
  return (
    <>
      <p>
        Running SocialReins yourself is not a hosted account with a different bill. You get the same code, and you also
        get the server, the database, the network apps and the pager. This guide is the honest list of what that
        involves. It follows the{" "}
        <Link href="/docs/self-hosted" className={link}>
          install guide
        </Link>{" "}
        and the README, so the two stay in step.
      </p>

      <h2>Three containers and one command</h2>
      <p>
        SocialReins runs as three containers: Postgres, brain (the Rust API) and web (the Next.js site and app). You
        need Docker with Docker Compose. The published images support <C>linux/amd64</C> and <C>linux/arm64</C>. The
        quick start is a clone, a script that writes the settings file and one command:
      </p>
      {/* A phone cannot show the commands whole, so the block scrolls: it takes focus to be reachable by keyboard. */}
      <pre tabIndex={0} className="min-w-0 overflow-x-auto rounded-xl bg-ink p-4 font-mono text-sm leading-relaxed text-paper">
        <code>{`git clone --recurse-submodules https://github.com/socialreins/socialreins
cd socialreins && sh scripts/init.sh   # writes .env: generated secrets, your email, the two addresses
docker compose up -d`}</code>
      </pre>
      <p>
        brain creates and migrates its database when it starts. For a look around on your own machine, the default
        local URLs work and the sign-in link is written to brain&apos;s log rather than emailed.
      </p>

      <h2>Settings you cannot skip</h2>
      <p>
        <C>sh scripts/init.sh</C> fills in the first three below and asks for the fourth; by hand, copy{" "}
        <C>.env.example</C> to <C>.env</C> and set them yourself. Docker Compose refuses to start while the database
        password or the owner email is empty.
      </p>
      <ul>
        <li>
          <C>POSTGRES_PASSWORD</C>: a long random value. <C>openssl rand -hex 24</C> is enough.
        </li>
        <li>
          <C>OWNER_EMAIL</C>: your email. That account is the server&apos;s admin. Without it, whoever signs up first
          owns the install.
        </li>
        <li>
          <C>ENCRYPTION_KEY</C>: encrypts the connected accounts&apos; tokens and app passwords. brain refuses to start
          without it, and refuses to start on a different one, so never change it. Back it up with the database and keep a copy off the server, because losing it means every account has to be connected again.
        </li>
        <li>
          <C>BRAIN_URL</C> and <C>WEB_URL</C>: where people reach the API and the site, with no trailing slash. They
          must share a registrable domain, because the session cookie lives on brain&apos;s host and is only sent from a
          page on the same site.
        </li>
        <li>
          <C>MAIL_LOG</C>, <C>RESEND_API_KEY</C> or <C>SMTP_URL</C>: mail can also be set up in the Admin console. With none of
          them, brain starts and sends no sign-in links (releases up to v0.4.1 refuse to start instead). <C>MAIL_LOG=true</C> is fine for a private trial and
          wrong for a team that expects email. Once you can sign in, set real mail in the Admin console under Email, with
          no restart. The Admin console also takes media storage, the AI key, billing and spam protection in place of
          their <C>.env</C> values.
        </li>
        <li>
          <C>REGISTRATION_DISABLED=true</C> and <C>OWNER_EMAIL</C>: for a personal install, so nobody else can create
          an account. Without an owner email, the first person to sign up owns the install.
        </li>
        <li>
          Billing is optional and off by default, so self-hosted SocialReins is free with every feature and no plan
          limits. To charge teams on your own server, open Admin, Settings, Billing, connect your own Stripe account
          and prices, and tick Charge for plans.
        </li>
        <li>
          <C>TRUST_PROXY=true</C>: only when a reverse proxy sets <C>X-Forwarded-For</C> and brain cannot be reached
          around it.
        </li>
      </ul>

      <h2>Domains, TLS and the proxy</h2>
      <p>
        The Compose file publishes its ports on <C>127.0.0.1</C> only. For a public install, put a reverse proxy with
        TLS in front, such as Caddy, nginx or Traefik, and send one hostname to each port: for example{" "}
        <C>app.example.com</C> to web on 3000 and <C>api.example.com</C> to brain on 8080. Both hosts sit under the
        same registrable domain. Two unrelated domains, or two separate <C>*.up.railway.app</C> hosts, will not keep
        you signed in.
      </p>
      <p>
        Certificates are the proxy&apos;s job, not the app&apos;s. Web sends HSTS on every response, so a browser that has seen
        the site once will keep using https for that hostname. Get the proxy and the certificate right before you
        invite anyone.
      </p>

      <h2>Media: a bucket or a disk</h2>
      <p>
        A post&apos;s images and video can be public https links, which is what the Library stores, or files uploaded from
        a device. Uploaded files need somewhere to live. brain supports two arrangements: an S3-compatible bucket,
        such as Cloudflare R2 or S3, set through the <C>S3_*</C> settings, or a directory on local disk set through{" "}
        <C>MEDIA_DIR</C>.
      </p>
      <p>
        A bucket is the easier option when the server may be replaced, because the media is not tied to that machine.
        A local directory is simpler and cheaper on one box, but it has to sit on a volume that survives a redeploy,
        and it suits a single brain instance rather than several. The media for a scheduled post is downloaded again
        at publish time, so losing the directory can break posts that were scheduled but not yet sent.
      </p>

      <h2>The platform apps</h2>
      <p>
        Every network is optional and shows as not configured until its app credentials are saved. For
        Facebook Pages, Instagram, Threads, LinkedIn, X, TikTok, YouTube and Pinterest you create your own developer
        app with the network, paste its keys in the admin console, under Settings and Social apps, or set them in <C>.env</C>, and register the redirect address that points at your
        brain host. The{" "}
        <Link href="/docs/self-hosted/apps" className={link}>
          network apps guide
        </Link>{" "}
        lists the variables and redirect addresses for each one.
      </p>
      <p>
        Bluesky, Mastodon and Telegram are the exceptions: they need no developer app. Bluesky takes an app password for the account, Mastodon your server and Telegram a bot of your own. Without an app, nobody can connect an account on the other networks. Those networks can ask
        for a review before their permissions work for anyone outside a test group, and some permissions, such as
        reading comments on a LinkedIn Page, need an approval that is not open to every app. Plan for the reviews to
        take longer than the install.
      </p>

      <h2>Backups, updates and the undo button</h2>
      <p>
        Back up two things together: a dump of the Postgres database and the <C>ENCRYPTION_KEY</C>. A database without
        the key cannot decrypt the account tokens, and a key without the database is not much use either. Keep a
        recent copy somewhere other than the server, and test a restore before you need one. Media in a bucket follows
        the bucket&apos;s own versioning and retention; media on local disk needs the volume backed up too. The{" "}
        <Link href="/docs/self-hosted/operate" className={link}>
          Operate guide
        </Link>{" "}
        has the exact commands, a restore drill and the upgrade steps.
      </p>
      <p>
        To upgrade, pull the new images and start the containers again. Migrations only move forward and are safe to
        rerun. Pull the repo first (<C>git pull</C>): <C>SOCIALREINS_VERSION</C> chooses the image tag and, unset, is the
        newest release your checkout knows. Set it to pin one: a release such as <C>v0.4.1</C>, <C>latest</C> or{" "}
        <C>main</C> (unreleased work). <C>docker compose down -v</C> removes everything, data included, so keep it for the day you
        really mean it.
      </p>

      <h2>What you are taking on</h2>
      <p>Self-hosting moves a specific list of jobs from us to you. It is worth reading the list before you start:</p>
      <ul>
        <li>The server, its operating system, the firewall, DNS and the TLS certificate.</li>
        <li>Email delivery, including the domain records that keep sign-in mail out of spam.</li>
        <li>Your own developer apps, their reviews, their rate limits and their quotas. X charges for the calls its API returns, and YouTube gives every app one daily quota shared by all its users.</li>
        <li>Monitoring, backups, restores and someone to notice when the site is down.</li>
        <li>Upgrades, and reading the release notes before one.</li>
        <li>Storage growth, and deciding when a local disk needs more room or a bucket needs a lifecycle rule.</li>
      </ul>
      <p>
        None of that is hidden, and none of it is hard every day. It is simply work, and it is the trade for keeping
        the data and the code on your own terms. If the list looks like a good use of your time,{" "}
        <Link href="/guides/open-source-vs-hosted-social-media-tools" className={link}>
          the open source versus hosted guide
        </Link>{" "}
        compares it with the alternative. If you would rather not run a server at all, the{" "}
        <Link href="/compare/postiz" className={link}>
          Postiz comparison
        </Link>{" "}
        shows another self-hosted option, with what it does differently.
      </p>
    </>
  );
}

export function InboxAutomations() {
  return (
    <>
      <p>
        A small team cannot watch every comment and DM all day. Automations are how SocialReins answers the predictable
        ones, and the inbox is where the rest land. The trick is knowing which is which: each network decides what an
        app may read and send, so the same automation does not work the same way everywhere.
      </p>

      <h2>The inbox is the starting point</h2>
      <p>
        Comments, mentions and DMs from your connected accounts arrive in one inbox. DMs with one person are grouped
        into a conversation and open as a chat. You can search by text or author, switch between Open and Done, filter
        by kind and by assignee, assign an item to a teammate, and answer with a saved reply. Everyone on the team
        sees the same inboxes.
      </p>
      <p>
        The inbox is live on Bluesky, Facebook Pages and Instagram. Threads (replies and mentions, with no DMs), X and
        YouTube (comments only) are in testing. X is off until a team turns it on for an account, because X charges for
        every post and message its API returns, and YouTube is off until a channel turns it on, because every app shares
        one daily quota. The{" "}
        <Link href="/features/inboxes" className={link}>
          inboxes page
        </Link>{" "}
        has the per-network detail, and the{" "}
        <Link href="/app-status" className={link}>
          app status page
        </Link>{" "}
        says what each network has approved.
      </p>

      <h2>The triggers that exist</h2>
      <p>An automation starts on one of these:</p>
      <ul>
        <li>A comment keyword, a DM keyword, or a first message (a welcome).</li>
        <li>A new follower, a like of your post, or a repost of your post. Those three are Bluesky only.</li>
        <li>A mention.</li>
        <li>A story reply or a story mention (Instagram, in testing), or a button tap.</li>
      </ul>
      <p>
        Conditions narrow it: the accounts, a set or only the posts you name, keywords, a person&apos;s first comment or
        message, weekdays and hours in your time zone, one of 23 languages, a person&apos;s first mention, a text with or
        without a link, and a question or a positive or negative mood read by AI. A very short text never matches the
        language and mood conditions, so a &quot;yes&quot; in a DM does not get treated as a full sentence.
      </p>

      <h2>The actions</h2>
      <p>
        A simple automation has one reply: a DM, a public reply, or both. A flow runs several steps in turn, with waits
        and buttons, and can wait for the person to answer before it goes on. A flow has up to 10 steps. Besides
        replying, an automation can:
      </p>
      <ul>
        <li>Hide a comment on Facebook, Instagram, Threads or X.</li>
        <li>Like a comment on Facebook, Bluesky or X, and repost or follow back on Bluesky.</li>
        <li>Tag the contact, so you can find those people later or send them a broadcast.</li>
        <li>Mail your team, assign the conversation, or stop newer automations from acting on the same item.</li>
      </ul>
      <p>
        A button under a flow&apos;s DM either sends a payload back (a quick reply, which can start a follow-up
        automation) or opens an https link. With a link button Facebook shows Messenger&apos;s button template and
        Instagram a generic template, so the DM text has to stay within 640 characters on Facebook and 80 on
        Instagram. Bluesky shows the link as a numbered line after the text.
      </p>
      <p>
        The{" "}
        <Link href="/features/automations" className={link}>
          automations page
        </Link>{" "}
        lists every trigger and action with the network it works on. Test an automation before it goes live: the test
        shows what would match and what would be sent, and sends nothing outside the app.
      </p>

      <h2>What each network refuses</h2>
      <ul>
        <li>
          <strong>Bluesky</strong> has no private reply to a comment. A DM reaches only people who follow you or take
          DMs from anyone, so keep a fallback public reply. Replies are 300 characters, and there are no story
          replies or buttons to tap.
        </li>
        <li>
          <strong>X</strong> has no private reply to a comment either, so a fallback public reply is how you answer.
          A DM goes only to someone who follows you or has DMs open. X bills every post, user and message, so an X
          account has a monthly budget and its automations stop when it is used up.
        </li>
        <li>
          <strong>Facebook and Instagram</strong> allow a private reply within 7 days of a comment, once per comment.
          Any other message has to arrive within 24 hours of the person&apos;s last message, and their answer starts a new
          24 hours. An Instagram DM is at most 1,000 bytes.
        </li>
        <li>
          <strong>Threads</strong> has no DMs, no private reply and no like for an app. An automation there can answer
          a reply or a mention in public and hide a reply directly under your post. A Threads-only automation that
          sends a DM is refused when you save it; with other networks beside it, the Threads items are skipped and the
          run log says why.
        </li>
        <li>
          <strong>Mastodon</strong> takes a reply or a mention, and the answer is a public reply that starts with the
          person&apos;s name. Automations send no private message, like or hide there, and never answer an account its
          owner marked as a bot.
        </li>
        <li>
          <strong>YouTube</strong> has only the comment trigger, and the answer is a public reply. It has no DMs and
          no private reply.
        </li>
        <li>
          <strong>LinkedIn</strong> is built and switched off until LinkedIn approves the app. A Page can answer
          comments in public or like them, but there is no DM and no hide. A personal profile can post but cannot run
          an automation.
        </li>
        <li>
          <strong>Pinterest</strong> has no comment or message API we could find, so it has no inbox and no
          automations.
        </li>
      </ul>

      <h2>Three automations worth starting with</h2>
      <ol>
        <li>
          <strong>Comment keyword to DM.</strong> Someone comments a keyword on a post, and the automation sends the
          link by DM with a public reply as the fallback. On Bluesky this works end to end today, and the test tells
          you which comment would match.
        </li>
        <li>
          <strong>Welcome message on Bluesky.</strong> A new follower gets a short DM. They already follow you, so the
          usual DM restriction does not block it, unless they have closed their DMs.
        </li>
        <li>
          <strong>Hide comments that carry a link.</strong> On Facebook, Instagram, Threads or X, an automation can
          hide a comment that matches the link condition. It removes the spam from the thread without deleting
          anything.
        </li>
      </ol>
      <p>
        A fourth is less visible but useful: tag the contact when someone asks about a topic, then send a broadcast to
        that tag later. Contacts with tags and notes are in the same place, and a broadcast is one DM to everyone with
        a tag, with each network&apos;s own limits respected.
      </p>

      <h2>Where a person still has to answer</h2>
      <p>
        Automations are for the predictable reply, not for the difficult one. Keep a person on complaints, refunds,
        legal questions and anything that needs an apology. Also keep one on the cases a network blocks: a DM outside
        Meta&apos;s 24-hour window, a person on Bluesky or X who does not follow you, a YouTube quota that is used up, and
        every LinkedIn comment until the app is approved. Assign those to a teammate in the inbox instead of writing
        another rule.
      </p>
      <p>
        Every run is listed with what was sent and, when something was refused, the reason. A team&apos;s automations can
        answer 500 comments a day, each automation can have its own daily limit and a cool-down, and one switch under
        Publishing rules pauses all of them. Read the run log once a week: a rule that skips half its items is usually a
        condition that needs widening, not a network being difficult. The{" "}
        <Link href="/guides/social-media-approval-workflow" className={link}>
          approvals guide
        </Link>{" "}
        covers the other half of a small team&apos;s process, the posts that go out.
      </p>
    </>
  );
}

export function OpenSourceHosted() {
  return (
    <>
      <p>
        A social media tool has to do two jobs: publish your posts, and keep the connection to each network alive. The
        open source versus hosted question is not really about which one can publish. It is about who runs the second
        job, who creates the developer apps, and what happens on the day a network changes its rules.
      </p>

      <h2>The three shapes you will meet</h2>
      <ul>
        <li>
          <strong>Hosted subscription.</strong> You sign up and pay for a plan. The vendor runs the servers and
          registers the network apps. Buffer, Hootsuite, Later, Metricool, SocialBee and Sprout Social are in this
          group in our{" "}
          <Link href="/compare" className={link}>
            comparisons
          </Link>
          .
        </li>
        <li>
          <strong>Open source, self-hosted.</strong> You run the code on your own server. SocialReins is AGPL-3.0 and
          free to self-host, with every feature.{" "}
          <Link href="/compare/postiz" className={link}>
            Postiz
          </Link>{" "}
          is AGPL-3.0 and self-hostable too.{" "}
          <Link href="/compare/mixpost" className={link}>
            Mixpost
          </Link>{" "}
          has a free Lite edition under MIT and paid Pro and Enterprise editions that are source-available rather than
          open source.
        </li>
        <li>
          <strong>API-first hosted.</strong> You get an API and build the interface, or use a thin one.{" "}
          <Link href="/compare/ayrshare" className={link}>
            Ayrshare
          </Link>{" "}
          and{" "}
          <Link href="/compare/post-bridge" className={link}>
            Post Bridge
          </Link>{" "}
          sit here. It is a good fit when posting is a feature inside your own product.
        </li>
      </ul>

      <h2>The questions that decide it</h2>
      <ol>
        <li>
          <strong>Who will operate it?</strong> A self-hosted tool needs someone to keep a server, a database, TLS,
          email and backups working. If nobody wants that job, it is not free, it is unpaid work.
        </li>
        <li>
          <strong>Who owns the network apps?</strong> On a hosted plan, the vendor&apos;s apps and their reviews are part of
          the service. Self-hosted, you create an app with each network, register its redirect address and wait for
          any review. Bluesky needs no app, which is why it is often the first network to work.
        </li>
        <li>
          <strong>Which features do you actually use?</strong> An inbox, automations, analytics, approvals and an API
          are not equally mature everywhere. The compare pages list what each tool says it does, read from its own site
          on a dated check.
        </li>
        <li>
          <strong>What does leaving look like?</strong> Self-hosted, the data is in your Postgres and the code is
          yours to read. Hosted, export varies by tool. Decide before you import a year of content.
        </li>
        <li>
          <strong>What is your time worth?</strong> Self-hosting has no licence fee. It does have a server bill and the
          hours you put in. A hosted plan has a clear price. Compare the two honestly rather than comparing a
          subscription with zero.
        </li>
      </ol>

      <h2>Cost is more than the plan price</h2>
      <p>
        SocialReins is free to self-host, and Cloud is priced at $190 a year or $19 a month for Scheduler and $490 a
        year or $49 a month with automation, and $990 a year or $99 a month for Agency, with a 7-day trial on a first plan; the{" "}
        <Link href="/pricing" className={link}>
          pricing page
        </Link>{" "}
        keeps that current. The self-hosted column still has a server, a domain and your time in it. Hosted tools in
        our comparisons range from free plans to per-seat prices, and each page links the source it was read from, so
        check the numbers there rather than trusting a summary.
      </p>
      <p>
        One cost is easy to miss: network charges. X bills for the posts and messages its API returns, on any tool. A
        YouTube app has one daily quota shared by all its users, which is why a YouTube inbox is off until a channel
        turns it on. Those costs and limits follow the app, not the licence.
      </p>

      <h2>Maintenance is the real difference</h2>
      <p>
        A hosted tool absorbs upgrades, security patches, database backups and the small changes networks make to
        their APIs. In exchange, you get the vendor&apos;s roadmap and its pricing. A self-hosted tool gives you the code
        and the data, and makes you the operator. Upgrades are a pull and a restart, but someone has to notice the
        release, read the notes and do it.
      </p>
      <p>
        This is the part where &quot;open source is cheaper&quot; stops being true for some teams. If nobody on the team enjoys
        operations, the hours spent on a failed certificate or a full disk can cost more than a year of a hosted
        plan. If someone does enjoy it, or the data has to stay on your own server, self-hosting is a good trade. Our{" "}
        <Link href="/guides/self-hosting-a-social-media-scheduler" className={link}>
          self-hosting guide
        </Link>{" "}
        lists the work in detail so the comparison is not abstract.
      </p>

      <h2>What open source gives you beyond the price</h2>
      <ul>
        <li>The data sits in your own Postgres, on your own server.</li>
        <li>You can read the code that talks to each network, and change it if you need to.</li>
        <li>No plan limit decides whether you can use the inbox or an automation.</li>
        <li>An API, an MCP server and signed webhooks are part of the product, not a higher tier.</li>
      </ul>
      <p>
        What it does not give you is a support desk that answers at 2am, or a vendor that has already spent months in
        each network&apos;s review process. Those are real things, and a hosted plan is often paying for exactly them.
      </p>

      <h2>A short way to decide</h2>
      <ol>
        <li>If you have no one to run a server, start hosted. Revisit when the bill or a data requirement pushes you.</li>
        <li>If your data must stay on your own infrastructure, self-host, and budget the operations time as part of the cost.</li>
        <li>If you need one specific feature that only one tool has, pick by that feature and accept the rest.</li>
        <li>If you are unsure, run a self-hosted trial on one network for a month. One network is enough to learn whether the work suits you.</li>
      </ol>
      <p>
        The{" "}
        <Link href="/compare" className={link}>
          compare index
        </Link>{" "}
        has a page for each tool, including where it fits better than SocialReins. If posting is only one part of a
        larger content rhythm, the{" "}
        <Link href="/guides/posting-cadence-small-team" className={link}>
          cadence guide
        </Link>{" "}
        covers what to do once the tool is chosen.
      </p>
    </>
  );
}

export function PostingCadence() {
  return (
    <>
      <p>
        Most posting advice arrives as a number with no source. This guide does not do that. There is no universal
        right cadence, and the numbers below are suggestions from our own experience, clearly marked as opinion. Use
        them as a starting point, then let your own week tell you what is sustainable.
      </p>

      <h2>Start from capacity, not from a target</h2>
      <p>
        Count what you can actually produce. Instagram needs an image or a video for every post. YouTube needs a video,
        with a title in the first line of the text. TikTok needs someone to confirm each post and its privacy choices.
        Pinterest needs a board and a pin image. A cadence that outruns your supply of good material turns into
        filler, and filler is harder to undo than a quiet week.
      </p>
      <p>
        The{" "}
        <Link href="/post-types" className={link}>
          post types page
        </Link>{" "}
        is the honest inventory of what you can publish where. Read it before you promise a network a schedule.
      </p>

      <h2>A starting rhythm for one person</h2>
      <p>
        Our opinion for a solo operator: choose one primary network and post once on each working day. Add one
        secondary network only when you can fill the first without thinking. Batch the writing into a single block,
        fill the queue, and spend a short window each day on replies instead of writing from scratch.
      </p>
      <p>
        If the primary network needs media you do not have, make the primary a text-first network and use the visual one
        for the posts that earn a photo. Bluesky, X, Threads, LinkedIn and Facebook Pages all take text. LinkedIn gives
        you 3,000 characters, Threads 500 and Bluesky 300, which changes how much you can say in one post.
      </p>

      <h2>Two to three people</h2>
      <p>
        With two or three people, the constraint stops being writing and becomes waiting. Give each person one job:
        one writes, one approves and one owns the inbox, or the same person approves and owns the inbox if the team is
        two. Then set one weekly rhythm:
      </p>
      <ul>
        <li>Monday morning: the writer fills the queue for the week.</li>
        <li>Monday afternoon: the reviewer clears the queue in one pass.</li>
        <li>Every day: the inbox owner answers what arrived, and assigns the rest.</li>
        <li>Friday: a short look at what got replies, and one change for next week.</li>
      </ul>
      <p>
        This is where the{" "}
        <Link href="/features#team" className={link}>
          approval step
        </Link>{" "}
        earns its place. One review window is enough for most small teams, and it is better than a rule that every post
        needs a meeting. The{" "}
        <Link href="/guides/social-media-approval-workflow" className={link}>
          approvals guide
        </Link>{" "}
        covers how to keep that window short.
      </p>

      <h2>Four to five people</h2>
      <p>
        At four or five people, the risk is no longer volume, it is ownership. Split by set: one brand or client per
        set, one person accountable for each. Keep the same weekly rhythm, but let each owner fill their own queue and
        have one reviewer cover the week. Add a network only when a named person owns it and can feed it. In our
        experience, a network nobody owns becomes a broken link in the bio within a month.
      </p>

      <h2>Choose the networks you can feed</h2>
      <ul>
        <li>
          <strong>Instagram</strong>: needs media for every post. It is the wrong primary network for a team with no
          photographer.
        </li>
        <li>
          <strong>YouTube</strong>: needs a video and a title. One good video a month beats four rushed ones, in our
          opinion.
        </li>
        <li>
          <strong>TikTok</strong>: needs a person to confirm each post, so it does not fit a fully automated queue.
        </li>
        <li>
          <strong>Pinterest</strong>: needs a board and a still image, and in our experience it rewards a library of
          pins more than a daily post.
        </li>
        <li>
          <strong>Bluesky, X, Threads, LinkedIn and Facebook Pages</strong>: take text, so they are the easiest to keep
          moving on a busy week.
        </li>
      </ul>

      <h2>Batch, queue, repeat</h2>
      <p>
        The queue is the mechanism that makes a cadence survive a bad week. Set weekly time slots for a set, and let a
        post take the next free one. One writing block fills several slots, and the calendar shows where the gaps are
        before they become emergencies. The{" "}
        <Link href="/docs/self-hosted/use#queue" className={link}>
          queue how-to
        </Link>{" "}
        walks through the setup.
      </p>
      <p>
        Three features reduce the amount of new writing a cadence needs. Recurring posts repeat an evergreen post daily,
        weekly or monthly, forever or until a date you set, and they are not for TikTok. RSS and Atom feeds turn new
        items into drafts, queued posts or published posts, which suits a blog that already publishes. The Library keeps
        captions, hashtag groups and media links, so a good post can be reused without rewriting it from memory.
      </p>

      <h2>Measure the few numbers that exist</h2>
      <p>
        SocialReins reads likes and comments on Bluesky, Facebook, Instagram, Mastodon, Threads and YouTube, shares on
        Bluesky, Facebook, Mastodon and Threads, and views on YouTube and Threads. Threads post analytics is built and waits
        for Meta&apos;s approval of its insights permission. It does not read reach, audience or follower reports yet,
        so a cadence review should not pretend to have them. Look at the posts that started a conversation, the ones that got shared, and
        the ones nobody answered. Then drop the format that never earns a reply.
      </p>
      <p>
        Our opinion: judge a month by three posts you would show a new colleague, not by the number of posts. If the
        cadence produced none, the problem is the material or the network, and posting more will not fix it.
      </p>

      <h2>A cadence that survives a bad week</h2>
      <p>
        Keep one evergreen slot in the queue so a sick day does not leave the account silent. When the week collapses,
        cut to the primary network and the one post that matters, rather than posting nothing everywhere. A smaller
        cadence you keep for a quarter beats a large one you abandon in three weeks. That is the only rule in this
        guide we would defend without asking about your accounts.
      </p>
    </>
  );
}

export function SlashingTime() {
  return (
    <>
      <p>
        Running a dozen accounts with two people is not a scheduling problem in the abstract. It is a pile of small
        repeated jobs: opening each network, pasting the same paragraph, choosing a time, checking that a link still
        opens, and answering the person who replied. Removing those jobs is most of the work of running more accounts
        without hiring, and the rest is knowing where a network will still ask for a person.
      </p>

      <h2>One post, several accounts</h2>
      <p>
        Accounts are grouped into a set, such as one brand or one client. The set picked in the top bar decides what
        Posts, the calendar, the queue and Analytics show, so a person can move between clients without opening a second
        tool. A post sent to several accounts stays one post: Posts lists it once, the calendar draws it once, analytics
        counts it once, and <strong>Take down all</strong> removes it from every network in one step. TikTok is the
        exception: it has no delete through another app, so that copy is deleted in the TikTok app.
      </p>
      <p>
        Choose the accounts under <strong>Post to</strong>. With two or more ticked, each network gets its own tab. Write
        the base text and add the media once, then open a tab for the networks that need something different: a shorter
        caption for Bluesky or X, a first comment on Facebook, Instagram, LinkedIn or YouTube, a thread on Bluesky,
        Threads or X, a carousel on Instagram, or a different image entirely. Changing one tab leaves the others alone.
        The{" "}
        <Link href="/post-types" className={link}>
          post types page
        </Link>{" "}
        is the full table of what each network accepts.
      </p>

      <h2>The work that disappears</h2>
      <p>
        The queue removes the most clicks. Set weekly time slots for a set, and a new post takes the next free one
        instead of asking for a date and a time. The calendar shows the month, and a scheduled post can be dragged to
        another day or moved with its own date picker. Duplicate copies a post with its text, media and network settings.
        The Library keeps media links, saved captions and hashtag groups, so a good caption is reused rather than
        rewritten from memory.
      </p>
      <p>
        Two features remove whole batches of typing. Bulk upload takes a CSV file and schedules many posts at once, with
        two exceptions: TikTok needs a person for every post, and a Pinterest pin needs a board on the account. An RSS
        or Atom feed turns each new item into a draft, a queued post or a published post, which suits a blog that already
        publishes. Recurring posts repeat a post daily, weekly or monthly, forever or until a date you set, and TikTok is
        the one network left out.
      </p>
      <p>
        Both of those last two are for material that already exists. A feed does not write a post, and a repeat does not
        make an old post new. They move work that is already done, which is exactly the work worth moving.
      </p>

      <h2>Where a network sets the pace</h2>
      <p>Four networks decide the shape of a cross-posted week, and none of them can be argued with:</p>
      <ul>
        <li>
          <strong>TikTok</strong> asks a person to confirm each post and its privacy and disclosure choices. It is not
          posted from a CSV file, it cannot repeat, and it is not offered for feeds. Until TikTok finishes its review of
          SocialReins, TikTok also lets posts go out only as private, and only from a private account.
        </li>
        <li>
          <strong>Instagram</strong> needs at least one photo or video. There is no text-only Instagram post, however
          short the caption.
        </li>
        <li>
          <strong>YouTube</strong> is always one video. The first line of the text is the title, which has to fit in 100
          characters, and the description after it holds up to 5,000 bytes. YouTube refuses the characters &lt; and
          &gt;, and a custom thumbnail needs a verified channel.
        </li>
        <li>
          <strong>Pinterest</strong> needs a board. Set a default board on the account, or pick one on the pin. A pin is
          one to five images or one video, and until Pinterest approves the app behind your install, its pins are
          visible only to you.
        </li>
      </ul>
      <p>
        Those are not bugs to route around. They are why the per-network tab exists, and why a post written for the
        smallest surface usually takes less time than a post written for the largest and then cut down. The{" "}
        <Link href="/instagram" className={link}>
          Instagram page
        </Link>{" "}
        and the{" "}
        <Link href="/socials" className={link}>
          publishing page
        </Link>{" "}
        list the rest of the formats.
      </p>
      <p>
        One more habit saves time on a busy week: check the result, not the schedule. A scheduled post is a promise to
        try, and each account answers on its own. When one account fails, the post&apos;s page shows the account, the
        reason and the retry, while the other accounts keep their state. A short look at Home in the morning groups the
        failures by network and reason, so the same missing file is fixed once rather than three times.
      </p>

      <h2>Approvals without a meeting</h2>
      <p>
        When the team requires approval, a member&apos;s scheduled post is held until an owner or admin approves it, or
        requests changes with a note of up to 500 characters. Posts by owners and admins are not held. The point is that
        the review happens in the queue rather than in a chat thread: the reviewer opens the waiting post, reads it once,
        and decides. Home lists the waiting posts for owners and admins, and the calendar marks a waiting post with a
        hollow dot, so the review has a place to start.
      </p>
      <p>
        This is the one step that adds time on purpose. It is still cheaper than a meeting, and it is covered in more
        detail in{" "}
        <Link href="/guides/social-media-approval-workflow" className={link}>
          the approvals guide
        </Link>
        .
      </p>

      <h2>A week that fits a small team</h2>
      <p>
        This part is our opinion, drawn from running small accounts rather than from a study. Name one writer and one
        reviewer for the week. The writer fills the queue in one block on Monday, with each network tab finished rather
        than left as a copy of the base text. The reviewer clears the queue in one pass the same day. One person owns the
        inbox, and a short look on Friday asks which post earned a reply and which format did not. That is one writing
        block and one review window, not a daily meeting.
      </p>
      <p>
        The queue is what makes that shape survive a bad week. A full queue can run while someone is away, and a quiet
        week is easier to plan than a missed one. The{" "}
        <Link href="/guides/posting-cadence-small-team" className={link}>
          cadence guide
        </Link>{" "}
        goes further into how many posts to plan, and it labels its opinions as opinions.
      </p>

      <h2>What the app cannot show you</h2>
      <p>
        Post analytics reads likes and comments on Bluesky, Facebook, Instagram, Mastodon, Threads and YouTube, shares on
        Bluesky, Facebook, Mastodon and Threads, and views on YouTube and Threads. Threads analytics is built and waits for
        Meta&apos;s approval of its insights permission. There are no reach, audience or follower reports. A plan to save time therefore
        cannot be justified with reach numbers inside the app. Use the replies, the comments and the posts that started
        a conversation, and keep a separate record if reach matters to your team.
      </p>
      <p>
        The{" "}
        <Link href="/features" className={link}>
          features page
        </Link>{" "}
        lists what is in each part of the product, and the{" "}
        <Link href="/pricing" className={link}>
          pricing page
        </Link>{" "}
        says which cloud plan holds what. Scheduling, sets, per-network captions and taking a post down are in the free
        self-hosted version, so the basics of running many accounts do not depend on a plan decision.
      </p>
      <p>
        The honest summary: a small team can run many accounts because the post, the queue and the calendar are shared
        work. It cannot run them without reading what comes back, and it cannot skip the few places where a network asks
        a person to confirm. Plan for those, and the rest is repetition the tool takes.
      </p>
    </>
  );
}

export function MetaLimits() {
  return (
    <>
      <p>
        Facebook and Instagram arrive together: one connect brings in your Pages and the Instagram accounts linked to
        them. They do not publish the same post, though, and the differences are where most failed scheduled posts come
        from. This guide lists what each surface accepts and what the app refuses before a request is made.
      </p>

      <h2>Two surfaces, two sets of numbers</h2>
      <p>
        A Facebook post in SocialReins goes to a Page, never a personal profile. An Instagram post goes to a business or
        creator account. The limits below are the ones the app enforces. They mirror the checks in the code that
        publishes, so a post that breaks one is stopped with a named reason instead of a network error after the fact.
      </p>
      <ul>
        <li>
          <strong>Facebook:</strong> 63,206 characters of text, up to 10 images, one video posted as a Reel, and a first
          comment of up to 8,000 characters.
        </li>
        <li>
          <strong>Instagram:</strong> a caption of up to 2,200 characters, a first comment of up to 2,200 characters, and
          either one photo, one Reel or a carousel of 2 to 20 slides. No text-only post.
        </li>
      </ul>
      <p>
        The character counts are not the same kind of count everywhere. Instagram counts Unicode code points, so an
        accented letter is one character and most emoji are one, though a combined emoji can count as several. X is the
        exception that counts some characters twice, but that is a different guide.
      </p>
      <p>
        The large numbers are ceilings, not targets. A Page that uses a tenth of the Facebook limit in one post is
        still a long post. Instagram&apos;s 2,200 is the number to write to, since a caption is read on a phone with the
        first two lines doing most of the work.
      </p>

      <h2>What media each surface takes</h2>
      <p>
        <strong>Facebook</strong> takes up to 10 JPEG, PNG or GIF images. One MP4 or MOV video goes out as a Reel, with a
        cover image in JPEG or PNG, and photos and videos cannot be mixed in one post. Facebook Stories are not offered
        yet.
      </p>
      <p>
        <strong>Instagram</strong> takes one JPEG, PNG or WebP photo, and PNG and WebP are turned into JPEG for you. One
        MP4 or MOV video goes out as a Reel. A carousel holds 2 to 20 photos, and a Motion Carousel holds 2 to 20 slides
        where any slide can be a video, so photos and videos can be mixed in a carousel even though they cannot be
        mixed in a single post. A video on its own is a Reel, not a carousel.
      </p>
      <p>
        Two Instagram rules are worth planning around. Instagram crops every slide to the shape of the first one, so make
        the first slide the shape you want the rest to follow. And a carousel counts as one post toward Instagram&apos;s
        daily limit.
      </p>
      <p>
        A text-only Instagram post is refused with <strong>media required</strong>, because Instagram has no text-only
        format. The same refusal covers YouTube, TikTok and Pinterest, for the same reason: each needs a file to show.
        The{" "}
        <Link href="/instagram" className={link}>
          Instagram page
        </Link>{" "}
        and the{" "}
        <Link href="/facebook" className={link}>
          Facebook page
        </Link>{" "}
        hold the full table, including the formats this guide skips.
      </p>

      <h2>Covers, comments and the small rules</h2>
      <p>
        A cover image is offered on Facebook, Instagram and YouTube, and only when the post holds exactly one video. It
        has to be a public https link. Facebook and YouTube take a JPEG or PNG, and Instagram takes a JPEG, PNG or WebP
        and turns it into a JPEG. A cover on a post with several files, a cover on another network, or a cover that is
        not an image link is refused with its own reason.
      </p>
      <p>
        A first comment exists on Facebook, Instagram, LinkedIn and YouTube only, and the app refuses one anywhere else.
        That is not a setting the team can change: Bluesky, Threads, X, TikTok and Pinterest have no first comment in
        the app. A first comment is a good place for a link, because the post itself can then stay free of a link. Meta
        does not publish a first-comment limit in its API documentation, so the app&apos;s figures are a guard rail
        rather than a promise from Meta.
      </p>

      <h2>What the app refuses, and why</h2>
      <p>Most refusals fall into a short list, and each one names what to change:</p>
      <ul>
        <li>
          <strong>No media where a network needs it:</strong> Instagram, YouTube, TikTok and Pinterest all refuse a post
          without a file.
        </li>
        <li>
          <strong>Too many files:</strong> more than 10 on Facebook, or more than 20 on Instagram.
        </li>
        <li>
          <strong>A file type the network does not take:</strong> an AVI video or a BMP image, for example.
        </li>
        <li>
          <strong>Mixed media where the network takes one kind:</strong> a video with photos on Facebook, or a PDF with
          images on LinkedIn.
        </li>
        <li>
          <strong>A first comment that is too long, or on a network without one.</strong>
        </li>
        <li>
          <strong>A cover that is not one video, not a supported type, or not a public link.</strong>
        </li>
        <li>
          <strong>Text over the limit, or an empty post.</strong>
        </li>
      </ul>
      <p>
        The editor gives a hint from a link&apos;s file extension, but the app reads the first bytes of every file when
        the post is saved, so a link ending in .jpg that is not an image is still refused. The network stays the final
        judge at publish time: an expired token or a media host that asks for a sign-in can still fail one account while
        the others go out. Opening the link in a private browser window before scheduling catches most of those.
      </p>
      <p>
        Read the refusals as a checklist rather than as errors. A post that failed for one account is not a lost post:
        the other accounts keep their state, the post&apos;s page names the account and the reason, and a retry sends
        only what did not go out.
      </p>

      <h2>A worked example</h2>
      <p>
        Say a team announces a new product with one photograph. On Instagram the post needs the photo, a caption under
        2,200 characters, and a first comment with the link if the caption is already long. On Facebook the same photo
        can go with a longer text and a first comment of up to 8,000 characters. The image is fine on both, so one file
        serves two tabs.
      </p>
      <p>
        Now say the announcement comes with a short video instead. On Instagram the video goes out as a Reel, with a
        cover in JPEG, PNG or WebP if the team has one. On Facebook it goes out as a Reel with a cover in JPEG or PNG.
        Neither surface accepts the video and the photograph in the same post, so the photograph becomes a second post
        or a slide in a carousel on a different day. Planning that split before writing is cheaper than discovering it
        at 9am.
      </p>
      <p>
        A third case catches people: a text-only update posts to Facebook without complaint and is refused for
        Instagram, because Instagram has no text-only format. Add one image, or send it to Facebook alone.
      </p>

      <h2>Plan the post around the smaller surface</h2>
      <p>
        When a post goes to both, write the Instagram caption first and let Facebook have the longer version. Instagram
        is the tighter surface: 2,200 characters, at least one file, and a shape set by the first slide. Facebook can
        then take the same idea with more room and a longer first comment.
      </p>
      <p>
        Keep one video in a post when the cover matters, because a cover with several files is refused. Use the
        per-network tabs rather than one caption for both, since the two audiences read differently even when they follow
        the same brand. And put the link in the first comment on both surfaces, where it does not compete with the
        caption for attention.
      </p>
      <p>
        The per-network tabs, first comments, covers and carousels are part of scheduling, and scheduling is in
        the free self-hosted version. The{" "}
        <Link href="/post-types" className={link}>
          post types page
        </Link>{" "}
        is the one table to keep open while planning, and{" "}
        <Link href="/guides/slashing-time-per-network" className={link}>
          the guide to running many accounts
        </Link>{" "}
        covers how the tabs and the queue fit into a week. If a post is refused, the post&apos;s own page names the
        account and the reason, so the fix is usually one field rather than a new post.
      </p>
    </>
  );
}

export function BlueskyBrands() {
  return (
    <>
      <p>
        Bluesky is the one network where publishing, the inbox and automations all work end to end in SocialReins. That
        makes it the easiest place to start, and the easiest place to learn what the rest of the product does. It is
        also a network with a short post and a direct culture, so a brand that arrives with a press release will be
        ignored politely.
      </p>

      <h2>What a Bluesky post can be</h2>
      <p>
        300 characters, counted as the characters a reader sees. Up to four images in JPEG, PNG, WebP or GIF, or one
        MP4 or MOV video, but not images and a video in the same post. A thread can add up to 25 replies after the first
        post. There is no first comment on Bluesky, so a follow-up belongs in the thread. There is no way to set a video
        cover image. Links in the text become clickable, which is why a link usually belongs in the post itself.
      </p>
      <p>
        Images can be up to 1 MB. A larger photo is made smaller for you before it is posted, and a larger GIF is
        refused. That is a small detail with a practical consequence: a screenshot exported at full size may be shrunk
        without asking, so check the result if the text in an image has to stay readable.
      </p>
      <p>
        The{" "}
        <Link href="/bluesky" className={link}>
          Bluesky page
        </Link>{" "}
        has the full table of what a post takes, including the formats the app does not offer.
      </p>

      <h2>Connecting an account</h2>
      <p>
        A Bluesky account connects with its handle and an app password, not the main password. That is a small security
        advantage for a team: the password used by the tool can be revoked without changing the one a person uses to
        sign in. It is also the one network that needs no developer app, so a self-hosted install can connect Bluesky
        before it has registered anything with another network.
      </p>
      <p>
        DMs are read only when the app password allows them. If a team wants the inbox without DMs, that is a choice
        made on the Bluesky side when the password is created, and the app respects it.
      </p>

      <h2>The inbox, replies and mentions</h2>
      <p>
        Replies to your posts and posts that mention you arrive on the Comments page, and DMs arrive in the Inbox as
        conversations. A public reply holds 300 characters, like a post. A quote of your post counts as a mention, so a
        brand that is being discussed sees the quote even when nobody typed the handle.
      </p>
      <p>
        There is no private reply to a comment on Bluesky. A DM reaches only someone who follows you or takes DMs from
        anyone, so the app cannot promise a private answer to a public comment. Keep a fallback public reply in the
        automation for exactly that case: the public answer is the one that always has somewhere to go.
      </p>
      <p>
        On Bluesky the limit that shapes a DM is who can receive it, not a timer in the app. If the person does not
        follow you and does not take DMs from anyone, the DM is refused and the fallback carries the answer.
      </p>
      <p>
        The{" "}
        <Link href="/features/inboxes" className={link}>
          inboxes page
        </Link>{" "}
        covers the readers, filters, assignment and saved replies that come with the inbox.
      </p>

      <h2>Likes and reposts are quiet activity</h2>
      <p>
        A like or a repost reaches SocialReins as quiet activity within a minute or two. Nobody has written anything, so
        there is nobody to message or tag. That is why a like or repost trigger takes only three actions: follow back, a
        mail to your team, or a stop. Reposting and following back go to Bluesky only, liking to Bluesky and Facebook,
        and none of them is ever done to your own accounts or to someone you already follow.
      </p>
      <p>
        Used well, that is enough. A follow back is a small, honest thank you, and a mail to the team is a useful nudge
        when a post is being shared. A brand that tries to turn every like into a sales conversation will find nothing
        here to automate, which is a feature of the network rather than a gap in the tool.
      </p>

      <h2>Automations that fit Bluesky</h2>
      <p>
        A comment keyword to DM is the clearest one: someone comments a keyword on your post, and the automation sends
        the link by DM with a public reply as the fallback. A welcome DM is the second: a new follower already follows
        you, so a DM reaches them unless they have closed their DMs. A mention can start a flow too, with conditions on
        the text, the time of day, the language or whether the person has mentioned you before.
      </p>
      <p>
        A team&apos;s automations can answer 500 comments a day, and each automation can have its own daily limit and a
        cool-down, so one person cannot trigger it again and again. One switch under Publishing rules pauses every automation.
        Test an automation before it goes live: the test shows what would match and what would be sent, and it sends
        nothing. The{" "}
        <Link href="/features/automations" className={link}>
          automations page
        </Link>{" "}
        lists every trigger and every action with the network it works on.
      </p>
      <p>
        A run that a network refused for rate limiting is tried again. Any other failure is final, so nobody gets the
        same message twice, and the run log keeps the reason. Read it now and then: a rule that skips half its items
        usually has a condition that is too narrow rather than a network being difficult.
      </p>

      <h2>What the app will not do on Bluesky</h2>
      <ul>
        <li>It will not send a DM to someone whose settings do not allow one, and it cannot make a private reply to a comment.</li>
        <li>It has no story replies and no buttons to tap, because Bluesky has neither.</li>
        <li>It does not offer a first comment or a video cover, for the same reason.</li>
        <li>It does not report reach, audience or followers. It reads likes, comments and shares for each post.</li>
      </ul>
      <p>
        Those limits are worth telling a client before the first campaign, because each one changes what a response plan
        can promise. A public reply and a follow back are the two moves that always exist.
      </p>

      <h2>Writing for 300 characters</h2>
      <p>
        Our opinion: one idea per post, with the link in the post rather than in a reply. A thread is better than a
        crammed paragraph when the idea needs three steps. Reply in public to the mentions that deserve it, and let the
        quiet activity stay quiet. A brand that posts less and answers more will look more at home than one that
        schedules a month of announcements and never opens the Comments page.
      </p>
      <p>
        A repost is the cheapest form of distribution on the network. A Bluesky post&apos;s numbers include likes,
        comments and shares, so reposts are part of the picture a colleague can read later. That is a better use of a
        minute than another scheduled post, and it is the kind of thing the quiet activity is for.
      </p>
      <p>
        Start with one account, one post a day and one automation. The{" "}
        <Link href="/guides/social-inbox-automations" className={link}>
          inbox and automations guide
        </Link>{" "}
        covers the rules that apply across networks, and the{" "}
        <Link href="/guides/posting-cadence-small-team" className={link}>
          cadence guide
        </Link>{" "}
        covers how much to plan. Bluesky is a good place to learn both, because it is the network where the whole loop
        works today.
      </p>
    </>
  );
}

export function LinkedInPages() {
  return (
    <>
      <p>
        LinkedIn is the network where the account type decides what a tool may do. Two accounts that look the same in a
        browser are different to an app: a personal profile and a company Page have separate permissions, and the Page
        carries an approval that a small team cannot grant itself. This guide says what works today, what waits, and
        what a team can do in the meantime.
      </p>

      <h2>Two kinds of LinkedIn account</h2>
      <p>
        SocialReins connects a personal LinkedIn profile through LinkedIn&apos;s Share on LinkedIn product. That is the
        account a person signs in with, and it can publish. A company Page is a different object, with its own
        administrators and its own API product, and it needs LinkedIn&apos;s approval before an app can post as the Page.
        The{" "}
        <Link href="/linkedin" className={link}>
          LinkedIn page
        </Link>{" "}
        describes the formats in one table; this guide is about the account and the permission.
      </p>

      <h2>What a personal profile can publish today</h2>
      <ul>
        <li>
          <strong>Text</strong> up to 3,000 characters, which is enough for a proper argument rather than a teaser.
        </li>
        <li>
          <strong>Images</strong>, up to 20, in JPEG, PNG or GIF.
        </li>
        <li>
          <strong>One video</strong> in MP4, on its own, or <strong>one PDF document</strong>, also on its own, which
          LinkedIn shows as slides to swipe through.
        </li>
        <li>
          <strong>A first comment</strong> of up to 1,250 characters.
        </li>
      </ul>
      <p>
        Photos and a video cannot be mixed in one post, LinkedIn has no threads, and polls are not offered yet. There is
        no cover image for a LinkedIn video. The 3,000 characters are the part that changes how a team writes: a
        LinkedIn post can carry the whole point in the post, with the first comment left for the link. The{" "}
        <Link href="/post-types" className={link}>
          post types page
        </Link>{" "}
        has the formats side by side with the other networks.
      </p>
      <p>
        A personal profile can post but never run an automation. LinkedIn lets no app read the comments on a
        member&apos;s posts, and its terms forbid automatic replies. That is not a switch the team can turn on.
      </p>

      <h2>Why a Page waits</h2>
      <p>
        Posting as a Page needs LinkedIn&apos;s Community Management API, approved for each app, for a registered
        organization with a verified Page and a Page administrator. Until that approval, a Page cannot be connected. The
        connect for Pages, posting as a Page and answering its comments are built and wait for that approval: once the
        app is approved, a second sign-in for Pages adds every Page the member administers.
      </p>
      <p>
        This is LinkedIn&apos;s gate, not a setting in SocialReins. No plan, price or self-hosted install skips it. The
        app is built to use the permission once it exists, which is why the next section reads the way it does.
      </p>
      <p>
        Before a team plans around a Page, it is worth checking three things on the LinkedIn side: the app belongs to a
        registered organization, the Page is verified, and the person connecting it administers that Page. A missing one
        of those holds the approval, and no change in SocialReins moves it forward. A personal profile, by contrast, can
        be connected now, and the app marks its token when it is close to ending.
      </p>

      <h2>No messages, and comments only after approval</h2>
      <p>
        LinkedIn gives apps no access to messages at all. There is no LinkedIn inbox, no LinkedIn DM and no LinkedIn
        broadcast. A conversation that starts in a comment has to be answered on LinkedIn itself, or moved to a channel
        that can carry it.
      </p>
      <p>
        Comments are narrower than messages but not absent. LinkedIn lets an app read comments on a Page&apos;s posts
        only, never on a personal profile&apos;s, and only after the approval above. Answering a Page&apos;s comments is
        built and switched off: it stays off until the app holds the permission, and an install turns it on only after
        that approval. The app never hides a comment because LinkedIn lets an app delete one but not hide it.
      </p>
      <p>
        A person writes and sends every reply. LinkedIn&apos;s terms forbid automated posting, so no automation runs on
        LinkedIn, approved or not. They also let an app keep a comment&apos;s text for two days only: after that the
        inbox links to the comment on LinkedIn.
      </p>
      <p>
        The{" "}
        <Link href="/features/automations" className={link}>
          automations page
        </Link>{" "}
        holds the same facts for the builder.
      </p>

      <h2>The rate limits behind the approval</h2>
      <p>
        The first tier allows 500 calls a day for the whole app and 100 for each member, and LinkedIn pushes nothing, so
        a Page is read every three hours rather than instantly. The reader stops at 80 reads and 100 calls a day. Those
        numbers matter when a team plans a fast reply: even after approval, LinkedIn is a network where a comment is
        answered in hours rather than seconds.
      </p>
      <p>
        Post numbers wait for the same approval. Reading the reactions, comments, reshares and impressions of a
        LinkedIn post is built, but not tried on a real account yet. Until LinkedIn approves the app, a post is
        published and listed, and its numbers are read on LinkedIn.
      </p>
      <p>
        No messaging also changes the shape of a reply plan. A team cannot assign a LinkedIn conversation in the inbox,
        cannot send a saved reply there and cannot tag the person as a contact from it. What it can do is watch the
        Page&apos;s notifications, answer in public where the comment is, and move a real conversation to email or a
        call once the person asks for one. That is a smaller promise than the other networks allow, and saying so in
        advance is better than discovering it during a launch.
      </p>

      <h2>What a team can do in the meantime</h2>
      <ul>
        <li>
          <strong>Post from a personal profile</strong>, which works today, with text, images, one video or one PDF.
        </li>
        <li>
          <strong>Schedule and queue it</strong> with the other networks. A LinkedIn post can share a post with eight
          other networks and still have its own text and media in its own tab.
        </li>
        <li>
          <strong>Use the first comment for the link</strong>, at up to 1,250 characters, and keep the post itself free
          of it.
        </li>
        <li>
          <strong>Put a document on LinkedIn</strong> as a PDF, which is the closest thing it has to a carousel.
        </li>
        <li>
          <strong>Keep approvals</strong>. The approval step is about who may publish, not about the network, so a
          member&apos;s LinkedIn post is held exactly like any other until an owner or admin decides.
        </li>
        <li>
          <strong>Answer comments on LinkedIn</strong>, where the notifications already are, and bring the customer into
          the inbox only on a network that supports it.
        </li>
      </ul>
      <p>
        The{" "}
        <Link href="/guides/social-media-approval-workflow" className={link}>
          approvals guide
        </Link>{" "}
        covers the review step, and{" "}
        <Link href="/guides/slashing-time-per-network" className={link}>
          the guide to running many accounts
        </Link>{" "}
        covers how one post can serve several networks without a second process for LinkedIn.
      </p>

      <h2>Deciding whether to wait</h2>
      <p>
        If Page publishing or Page comment management is the requirement, the honest answer is that it waits on
        LinkedIn, and no date should be promised for it. If a personal profile and a review workflow are enough, the
        work can start today: connect the profile, write the post, schedule it, and answer the comments on LinkedIn while
        they are still warm.
      </p>
      <p>
        One practical check before planning a month: LinkedIn tokens last about 60 days, and only approved partner apps
        get a refresh token. The app marks an account whose token ends within seven days, so a reconnect takes a minute
        rather than costing a scheduled post. Put that check in the same weekly pass as the queue and the inbox, and
        LinkedIn stops being the account nobody remembered to renew.
      </p>
    </>
  );
}

export function XInboxCost() {
  return (
    <>
      <p>
        X bills an app for what it reads from its API, on pay-per-use terms. An inbox that checks for new mentions all
        day can therefore cost real money, so the X inbox in SocialReins is off until you turn it on, and it spends
        from a budget you set.
      </p>

      <h2>What X charges</h2>
      <p>
        These are the rates on{" "}
        <a href="https://docs.x.com/x-api/getting-started/pricing" className={link} rel="noopener">
          X&apos;s pricing page
        </a>
        , read on 9 December 2026. Prices change, so check the page before you plan around them.
      </p>
      <ul>
        <li>Reading a post: $0.005 for each post returned.</li>
        <li>Reading a user: $0.010 for each user returned, so a mention costs a post and the person who wrote it.</li>
        <li>Reading a DM event: $0.010 for each event returned.</li>
        <li>Creating a post or sending a DM: $0.015 for each request.</li>
      </ul>
      <p>
        X bills a resource once in a 24-hour UTC day: asking again for one it already charged for is free, which X calls
        a soft guarantee. A cheaper read rate exists, but only for reading the posts of the account that owns the
        developer app, so it does not help a team reading its own inbox.
      </p>

      <h2>What that adds up to</h2>
      <p>
        A mention and its author cost at most $0.015 to read ($0.005 plus $0.010). A month with 100 mentions from 100
        different people costs at most $1.50. The same month with 100 DMs from 100 people costs at most $2, because each
        DM event and its sender are both billed. Those are ceilings from X&apos;s published rates: a person who writes
        often is billed once a day, so the real figure is usually lower. They have not yet been compared with a live X
        bill.
      </p>

      <h2>How SocialReins keeps it small</h2>
      <ul>
        <li>
          The X inbox is off for every account. A team turns it on for one account in that account&apos;s settings, and
          it can read mentions, replies and DMs separately from publishing.
        </li>
        <li>
          It reads once an hour by default, and you can set it anywhere from every 15 minutes to once a day. Each read
          asks only for what is new.
        </li>
        <li>
          Every post, user and DM event X returns is counted against a monthly budget for that account. The default is
          $2, and you can set anything from $0.10 to $100.
        </li>
        <li>
          When the budget is used up, reading stops until the 1st of the next month (UTC) or until you raise it.
          Automations that answer on X stop too once the budget cannot pay for one more reply.
        </li>
        <li>
          If X says the app is out of credits or has reached its usage cap, reading pauses until a person resumes it.
          After five failed reads in a row it pauses, and tries again by itself two hours later.
        </li>
      </ul>

      <h2>What you pay for, when you run it yourself</h2>
      <p>
        A self-hosted SocialReins uses the X developer app you register, so X bills that app. The{" "}
        <Link href="/docs/self-hosted/apps" className={link}>
          network apps guide
        </Link>{" "}
        shows where to create it and which permissions the inbox asks for. The budget is SocialReins&apos; own limit on
        top of whatever X allows, and it is the one you can see before the bill arrives.
      </p>

      <h2>Where this stands</h2>
      <p>
        The X inbox is in testing, as the{" "}
        <Link href="/features/inboxes" className={link}>
          inboxes page
        </Link>{" "}
        says, and the{" "}
        <Link href="/guides/social-inbox-automations" className={link}>
          inbox and automations guide
        </Link>{" "}
        covers what the other networks allow. If your replies to X are rare, a $2 budget and an hourly read will
        probably never be reached. If you expect a lot, raise the interval first and the budget second.
      </p>
    </>
  );
}

export function SocialMediaMcp() {
  return (
    <>
      <p>
        MCP is a standard way for an AI assistant to use a tool. SocialReins has an MCP server built into its API, so an
        assistant such as Claude, ChatGPT or Cursor can read your accounts and posts and schedule, check and review
        posts for you. It calls the same code as the app and the REST API, so the rules, limits and errors are the same
        everywhere.
      </p>

      <h2>Connect it with a sign-in</h2>
      <p>
        The server is at your <C>BRAIN_URL</C> followed by <C>/mcp</C>, and it needs no extra process. An assistant that
        supports MCP sign-in needs only that address. Add it as a connector or custom MCP server, and the assistant
        opens SocialReins in your browser. You pick the team, choose Full access or Read only, and allow. You must be an
        owner or admin. The assistant receives an API token named after it, which you can see and revoke on the API
        tokens tab of Team.
      </p>
      <ul>
        <li>Claude: Settings, Connectors, add a custom connector and paste the address.</li>
        <li>ChatGPT: Settings, Connectors, create one with the same address.</li>
        <li>Cursor and VS Code: add an MCP server of type <C>http</C> with the address; the editor starts the sign-in.</li>
      </ul>
      <p>
        A tool with no sign-in, or a script, can use an API token as a bearer token instead. The{" "}
        <Link href="/docs/mcp" className={link}>
          MCP server docs
        </Link>{" "}
        have the exact commands.
      </p>
      <p>
        In Claude Code, the official plugin connects with one install to SocialReins Cloud. For your own server, change the server URL in the plugin&apos;s MCP config to your <C>BRAIN_URL</C> plus <C>/mcp</C>. Add the marketplace <C>socialreins/socialreins</C> and install <C>socialreins@socialreins</C>.
      </p>

      <h2>What to ask it</h2>
      <ul>
        <li>&quot;List my connected accounts and sets.&quot;</li>
        <li>&quot;Check this post against each network, then schedule it to my English set for tomorrow at 9.&quot;</li>
        <li>&quot;Put this in the next free slot of the queue.&quot;</li>
        <li>&quot;Show last month&apos;s analytics for the Spanish set.&quot;</li>
        <li>&quot;Approve the posts waiting for review in the client set.&quot;</li>
      </ul>
      <p>
        The tools cover accounts and sets, posts, approvals, repeating posts, the queue, lists, the media library and
        snippets, feeds and labels, and analytics. What a network accepts is the same as in the app, so the{" "}
        <Link href="/post-types" className={link}>
          post types page
        </Link>{" "}
        applies to a post an assistant makes too.
      </p>

      <h2>Keep it on a short lead</h2>
      <ul>
        <li>
          Choose <strong>Read only</strong> when the assistant should only look. It can list and get things, and it can
          check a post with <C>validate_only</C>, which creates nothing.
        </li>
        <li>A token for one set cannot reach other sets, and cannot use the media library, snippets or uploads.</li>
        <li>Comments and messages stay out of reach unless you tick them when you connect the assistant.</li>
        <li>
          Revoke the token to stop an assistant that made a mistake. A published post can be taken down where the
          network allows it.
        </li>
      </ul>

      <h2>On your own install</h2>
      <p>
        The server is part of the API you already run, so there is nothing to add. SocialReins Cloud is by invitation
        today, so most people connect an assistant to a{" "}
        <Link href="/guides/self-hosting-a-social-media-scheduler" className={link}>
          self-hosted install
        </Link>
        . The{" "}
        <Link href="/docs/api" className={link}>
          REST API docs
        </Link>{" "}
        cover the tokens and scopes both share.
      </p>
    </>
  );
}

export function AnsweringComments() {
  return (
    <>
      <p>
        Past a few comments a day, the hard part is not writing replies. It is knowing which comments nobody has
        answered, on which post, on which network. SocialReins puts every comment and mention in one list and keeps
        track of what has been answered, so the team works from the list and not from each network&apos;s app.
      </p>

      <h2>One list, grouped by post</h2>
      <p>
        The Comments page shows the comments and mentions of your connected accounts together, with the person, the
        network, the account and the post. Comments are grouped by post, with the post&apos;s text and picture, how many
        comments it has and how many are unanswered. The group with the newest unanswered comment comes first, so the
        top of the page is where to start. The{" "}
        <Link href="/docs/self-hosted/comments" className={link}>
          Comments guide
        </Link>{" "}
        lists what each network sends.
      </p>

      <h2>Filters a team can share</h2>
      <p>
        Filter by network, account, answered or not, assignee, dates, hidden comments, a keyword or one post. Each filter
        is in the address, so a link shares it, and a saved filter keeps it. Assign a comment to a
        teammate so two people do not answer the same one.
      </p>

      <h2>Replies that are not lost</h2>
      <p>
        A reply is saved first and sent in the background, once. If a send fails, the reply comes back with its text
        kept, so nothing is retyped. After you reply, the next comment opens at once. An answered comment stays in the
        list marked Replied, with what was said, so the next person sees it was handled.
      </p>
      <p>
        On Facebook and Instagram, a comment that was deleted before you answered would otherwise fail without a clear
        reason. SocialReins checks once, in the background, that the comment is still there. When Meta no longer has it,
        it tells you, and you keep it as deleted and move on.
      </p>

      <h2>Save the typing, not the thinking</h2>
      <ul>
        <li>Saved replies hold the answers you give often. Insert one, then edit it for the person.</li>
        <li>AI drafts suggest a reply in the account&apos;s voice. A person reads it, changes it and sends it.</li>
        <li>
          Automations answer on their own for keywords and rules you set, such as a keyword that sends a DM. See the{" "}
          <Link href="/guides/social-inbox-automations" className={link}>
            inbox and automations guide
          </Link>
          .
        </li>
      </ul>
      <p>
        Keep a human on anything that needs judgment: a complaint, a refund, a joke that could be taken the wrong way.
        An automation is for the same question asked the same way a hundred times.
      </p>

      <h2>Where it stands today</h2>
      <p>
        The inbox is live on Bluesky, Facebook Pages and Instagram. Threads, X and YouTube are in testing, as the{" "}
        <Link href="/features/inboxes" className={link}>
          inboxes page
        </Link>{" "}
        and the{" "}
        <Link href="/app-status" className={link}>
          app status page
        </Link>{" "}
        say. X only returns posts that mention the account, and reading it costs money, so its inbox is off until you
        turn it on; the{" "}
        <Link href="/guides/x-inbox-cost" className={link}>
          X inbox cost guide
        </Link>{" "}
        has the numbers. TikTok and Pinterest send no comments to read.
      </p>
    </>
  );
}

export function UtmAndShortLinks() {
  return (
    <>
      <p>
        There are two ways to learn which post sent a visitor, and SocialReins has a switch for each. UTM tags add
        parameters to the link, and your analytics tool reads them. Short links go through SocialReins first, and
        SocialReins counts the clicks. Both are off by default, and both are set for a team under Publishing rules, Link tags.
      </p>

      <h2>UTM tags</h2>
      <p>
        When a post publishes, each web link in its text, thread and first comment gets <C>utm_source</C>,{" "}
        <C>utm_medium</C> and <C>utm_campaign</C>. By default the source is the network&apos;s name, so each network is
        tagged on its own, the medium is <C>social</C>, and the campaign is the name of the post&apos;s list if it has
        one. A team can set its own source, medium and campaign, and a single post can set its own campaign or turn tags
        off. Values are saved in lower case with dashes, as analytics tools expect.
      </p>
      <p>The composer shows each network&apos;s link as it will look before you schedule.</p>

      <h2>What tagging leaves alone</h2>
      <ul>
        <li>A link that already has a <C>utm_</C> parameter.</li>
        <li>A link already shortened by another service, such as bit.ly or t.co.</li>
        <li>Links that are not http or https, and the text around a link.</li>
        <li>A post that would go over its network&apos;s length limit once tagged: it goes out untagged.</li>
      </ul>
      <p>
        A post keeps the setting it was made with. Turning tags on never changes posts that are already made or
        scheduled.
      </p>

      <h2>Short links with click counts</h2>
      <p>
        An owner or admin ticks &quot;Shorten the links in posts and count clicks&quot;. From then on, a new post&apos;s
        links go out as short links to the same place, after any tags are added. A post can turn it on or off for itself
        in the composer. A published post&apos;s page lists its short links with their clicks, and Analytics shows
        Clicks in the totals, by network and on the top posts. Clicks are counted per link and day, with nothing about
        who clicked, and crawlers and link previews are not counted.
      </p>

      <h2>What neither can tell you</h2>
      <p>
        Tags tell your analytics tool where a visit came from, and the short-link count tells you how many people
        clicked. They are different measurements. A click on a short link is not a visit on your site, so the two will
        not match, and neither says whether a visitor bought anything. Use the tags for what happens on your site and the
        click count for which post earned the click.
      </p>
      <p>
        Both work on any post the{" "}
        <Link href="/guides/schedule-post-to-several-networks" className={link}>
          scheduler
        </Link>{" "}
        publishes. The{" "}
        <Link href="/docs/self-hosted/use#short-links" className={link}>
          short links docs
        </Link>{" "}
        have the exact steps.
      </p>
    </>
  );
}
