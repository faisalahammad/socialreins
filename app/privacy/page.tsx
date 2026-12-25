import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { ContactLink, LegalPage } from "@/components/legal-page";

const link = "font-bold underline decoration-signal decoration-2 underline-offset-4 hover:text-signal-deep";

export const metadata: Metadata = pageMetadata("/privacy");

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy" updated="25 December 2026">
      <p>
        SocialReins is an open-source social media manager. The hosted service at socialreins.com is operated by Binary Labs
        LLC, a company in Wyoming, United States, and built and supported by Bytech, a company in Bangladesh, which controls
        the data on the service. This page explains what the service stores about you, why, and how to have it deleted. In this policy, &quot;we&quot; means Binary Labs LLC and Bytech together. If you have a question, <ContactLink />.
      </p>

      <h2>What we store</h2>
      <ul>
        <li>Your account: your email address and name.</li>
        <li>
          If you sign in with Google: your Google account id, email address, name and profile picture link, the basics Google
          shares for sign-in.
        </li>
        <li>Sign-in data: your sessions, passkeys (their public keys, never your fingerprint or face) and short-lived email sign-in links.</li>
        <li>Your teams: their names, members, roles and invitations.</li>
        <li>
          Connected social accounts: each account&apos;s handle, display name, avatar link, and the tokens or app passwords
          that let SocialReins post for you. Tokens and app passwords are encrypted before they are stored and are never
          shown back to anyone.
        </li>
        <li>
          Your posts: their text, the links to their images, when they are scheduled, and where they were published. Files
          you upload from your device for a post (images, video, PDFs) are kept for as long as described under Keeping and
          deleting data.
        </li>
        <li>
          Your inbox, if you use it: the comments, replies and direct messages your connected accounts receive, with the
          sender&apos;s name and handle as the network gives them, and the contacts, automations, broadcasts and newsletter
          subscribers your team sets up. We also keep a small copy of the picture of a post that has comments and of a
          Facebook commenter&apos;s profile photo, so they still show after the network&apos;s own link stops working. A copy is
          deleted after the inbox history it belongs to is.
        </li>
        <li>
          Billing: your team&apos;s plan, its status and renewal dates, its Stripe customer and subscription ids, and its
          credit balance. Card details stay with Stripe; we never see or store your full card number.
        </li>
        <li>
          Short links, if a team uses them: when someone opens a socialreins.com/l/ link from a post, we count one click
          for that link and that day. We store no IP address, cookie or visitor id with it.
        </li>
        <li>Basic security records, such as counts of recent attempts used for rate limits.</li>
        <li>
          Site visits, only if you accept analytics cookies: our public pages (not the app, not public post pages) then
          use Google Analytics, which tells us which pages are visited and from where. It never sees your posts,
          accounts or anything you do once signed in. See Cookies below.
        </li>
      </ul>

      <h2>Why we store it</h2>
      <p>
        Only to run SocialReins for you: to sign you in, keep your account secure, let your team work together, and
        publish, schedule and take down your posts on the accounts you connect. We do not sell your data, share it with
        advertisers, or use it for ads.
      </p>

      <h2 id="cookies">Cookies</h2>
      <ul>
        <li>
          To run the site: a cookie that keeps you signed in, and small settings your browser keeps, such as the theme and
          which menu groups are open. These are needed for SocialReins to work, so we do not ask first.
        </li>
        <li>
          Where you came from: if you followed a link we posted that ends in <code>utm_source=</code> and a short name
          such as <code>bluesky</code>, your browser keeps that name until you close the tab. It is sent nowhere unless you
          join the waitlist, and then it is saved with your signup so we know which link worked. No cookie and no id.
        </li>
        <li>
          Your choice: if our public pages offer analytics cookies, we remember whether you pressed Accept or Reject in a
          cookie called sr_consent for 6 months, then ask again.
        </li>
        <li>
          Google Analytics: loaded only on our public pages (not the app, not public post pages, not pages with a link
          token in the address) and only after you press Accept. Before that, and after Reject, nothing is loaded from
          Google. We turn off Google&apos;s advertising features and send page addresses without anything after the question mark.
          If you reject after accepting, we clear its cookies.
        </li>
        <li>
          The sign-in and contact forms may load a check from Cloudflare (Turnstile) that tells people from bots. Cloudflare
          receives your IP address and browser details for that.
        </li>
      </ul>
      <p>
        You can change your choice at any time with Cookie settings in the footer of this page.
      </p>

      <h2>AI replies and AI steps</h2>
      <p>
        AI is off for a team until an owner or admin turns it on, on the team&apos;s AI page. While it is off, SocialReins
        sends nothing to an AI provider. Once it is on, we send a provider text only for what the team uses:
      </p>
      <ul>
        <li>
          An automation with an AI step (an AI reply by direct message, an AI public reply, a held AI draft, or a check of
          whether a message asks a question or of its mood), and automatic comment replies: the instructions or tone the
          team wrote, the text of the incoming comment or message (its first 1,000 characters), the sender&apos;s name (the
          first 64 characters) and the name of the network. For the question check, only the message text.
        </li>
        <li>
          Reply suggestions, when a member asks for them on a comment: the same as above, plus the text of the post the
          comment is under (its first 2,000 characters), the descriptions of its images and how many it has (never the
          files), and up to 6 earlier comments and replies in the same thread (500 characters each). With learning on,
          also the team&apos;s voice (up to 1,000 characters) and up to 8 replies the team sent earlier with the comments
          they answered; and, when a member gives one, their note on what should change (up to 300 characters).
        </li>
      </ul>
      <p>We do not send your other messages, your contacts or your sign-in details.</p>
      <p>Learning is on unless an owner or admin turns it off on the AI page. With it on, we keep, for that team only:</p>
      <ul>
        <li>
          each set of reply suggestions shown to a member, with the comment&apos;s text and any note the member wrote when
          asking for new ones;
        </li>
        <li>the first reply the team then sends to that comment;</li>
        <li>
          on each reply sent from SocialReins, whether it was typed by hand, an AI suggestion sent as it was, an AI
          suggestion changed before sending (and how much of it changed) or sent by an automation, and which suggestion
          it came from.
        </li>
      </ul>
      <p>
        This shows the AI how the team answers. It is used only for that team&apos;s suggestions, never for another team and
        never to train any model. It is deleted with the comment (when it is deleted or reaches the inbox&apos;s retention
        limit), with the account or with the team, and it is in the team&apos;s data export. Suggestions that nobody answered
        are deleted after 7 days, the next time the team asks for suggestions, and are never used as examples.
      </p>
      <p>
        With learning off, none of this is kept. A reply sent by an automation is still marked as sent by an automation.
      </p>
      <p>
        With learning on, SocialReins reads your team&apos;s own sent replies, the suggestions you were shown and your
        Regenerate notes from time to time, and writes a short list of learned lines that describe how your team writes.
        These lines are added to the prompt for your team&apos;s reply suggestions. For such a run the AI provider receives
        your team&apos;s instructions and rules, its learned lines, up to 60 of its sent replies with the comments they
        answered, up to 30 sets of suggestions it was shown and up to 30 of its notes.
      </p>
      <p>
        We keep the learned lines and a history of each run (when it ran, how much it read, what it changed and what it
        cost). They are kept per team, never shared with other teams and never used to train a model. You can edit or
        delete any line. Turning learning off stops the runs and stops the lines being used. The lines and the run
        history are in your data export and are deleted with the set or team.
      </p>
      <p>
        With SocialReins AI, the provider is Anthropic, using our account. A team can instead use its own key for any
        Anthropic-compatible or OpenAI-compatible service, at the address the team gives. The key is stored encrypted,
        and only its last 4 characters are ever shown back. With a team&apos;s own key, the text above goes to that service,
        under the agreement between the team and it. Each provider handles what it receives under its own terms and
        privacy policy, which we do not control.
      </p>

      <h2>Google user data</h2>
      <p>
        When you choose &quot;Continue with Google&quot;, SocialReins asks Google only for the openid, email and profile
        scopes. We use that data solely to sign you in and to create or find your account. Connecting a YouTube channel or
        a Google Drive is a separate step that you start, with its own Google permission screen.
      </p>
      <h3>YouTube</h3>
      <p>
        SocialReins uses YouTube API Services. When you connect a channel, Google asks you for three permissions, and we use
        them only for this:
      </p>
      <ul>
        <li>Upload videos (youtube.upload): to upload the videos you publish or schedule, with their title, description, visibility and cover.</li>
        <li>
          See your channel (youtube.readonly): to show the channel&apos;s name, handle and picture, the views, likes and
          comment counts of the videos you published with SocialReins, and the playlists it keeps for your lists.
        </li>
        <li>
          Manage videos and comments (youtube.force-ssl): to post a first comment, read, answer, hold, reject and delete
          comments when you use the inbox, keep playlists in step with your lists, and take down a video when you ask.
        </li>
      </ul>
      <p>
        We store the channel&apos;s id, name, handle and picture link, the encrypted tokens, the ids and counts of the videos
        you published, and, only if you turn on the YouTube inbox, the comments on your videos with each writer&apos;s name,
        handle, channel id and picture link. Your team sees this in SocialReins. We share it with nobody else, except where
        your team tells SocialReins to: a webhook, API token or chat alert your team sets up, or an AI provider if your
        team turned AI on (see AI replies and AI steps). We never sell it or use it for ads.
      </p>
      <p>
        Comments and video titles are deleted after 30 days. We check counts and channel details with YouTube again at least
        every 30 days, and delete them if we no longer can. When you disconnect the channel, we delete its tokens, comments
        and counts at once and end our access at Google, unless another team here still has the same channel. You can also end our access yourself on{" "}
        <a href="https://security.google.com/settings/security/permissions" className={link}>
          Google&apos;s security settings page
        </a>
        ; we then delete the data within 30 days. For anything else about this data, <ContactLink />. Google&apos;s own
        handling of your data is described in the{" "}
        <a href="http://www.google.com/policies/privacy" className={link}>
          Google Privacy Policy
        </a>
        .
      </p>
      <h3>Google Drive</h3>
      <p>
        If your team connects a Google Drive for media, we ask only for the files you pick (drive.file). We store the
        account&apos;s email address, its encrypted token and which files were picked, and read a file only to show and
        publish the post it is in. We cannot see the rest of the Drive. We do not read your Gmail or contacts.
      </p>
      <h3>Limited use</h3>
      <p>
        SocialReins&apos; use and transfer of information received from Google APIs to any other app will adhere to the{" "}
        <a
          href="https://developers.google.com/terms/api-services-user-data-policy"
          className="font-bold underline decoration-signal decoration-2 underline-offset-4 hover:text-signal-deep"
        >
          Google API Services User Data Policy
        </a>
        , including the Limited Use requirements. We do not transfer Google user data to others except as needed to run
        the service, to comply with the law, or with your consent, and no person reads it unless you ask us to for
        support or the law requires it.
      </p>

      <h2>Who helps us run it</h2>
      <p>The hosted service uses these providers (sub-processors), each only to run SocialReins:</p>
      <ul>
        <li>Railway hosts the servers and the database.</li>
        <li>
          Cloudflare provides our domain names and the Turnstile check on the sign-in and contact forms, and holds
          temporary copies of post images and video and the encrypted database backups in its R2 storage. Only the www
          address goes through Cloudflare (it redirects to socialreins.com); visits to socialreins.com and to our API go
          straight to Railway.
        </li>
        <li>Resend sends our emails: sign-in links, invitations, notices, and the newsletters your team sends.</li>
        <li>Stripe takes payments for plans and credits.</li>
        <li>Google Analytics counts visits to our public pages, only if you accept (see Cookies).</li>
        <li>
          Sentry (EU region) receives an error report when something breaks: the error message, where in the code it
          happened, and which version of SocialReins was running. We take off request details, cookies and your account
          details before it is sent, and we do not send your posts, comments or messages. An error message can still,
          rarely, quote a value such as an email address.
        </li>
        <li>Anthropic writes and judges AI replies and suggestions with SocialReins AI; with a team&apos;s own key, the service the team chose does (see AI replies and AI steps).</li>
        <li>
          The networks you connect. When you publish, or when SocialReins reads your inbox, it talks to the network&apos;s own
          service (such as Bluesky, Facebook, Instagram, Threads, LinkedIn, X, TikTok, YouTube or Pinterest) under that
          network&apos;s own terms. Your browser also loads some images, such as avatars, straight from those services.
        </li>
        <li>
          Addresses your team gives us: when SocialReins downloads an image or feed, or sends a webhook, from or to a link
          your team provided, the site behind that link sees our server&apos;s address.
        </li>
      </ul>

      <h2>Keeping and deleting data</h2>
      <ul>
        <li>We keep your account data for as long as your account exists.</li>
        <li>Email sign-in links expire after 15 minutes and sessions end when you sign out or they expire.</li>
        <li>Disconnecting a social account deletes its stored token or app password at once.</li>
        <li>
          Disconnecting a social account keeps its inbox history (comments, replies, direct messages and the contacts they
          came from) and its place in your sets and inboxes for 30 days, out of sight and unused, so that connecting the same account to the same team again brings
          it back. After 30 days it is deleted for good, and it is deleted at once with the team. A YouTube channel&apos;s and a LinkedIn
          account&apos;s history is not kept: it is deleted when you disconnect. To have it deleted sooner,
          <ContactLink />.
        </li>
        <li>A deleted set can be restored for 30 days, then it is purged for good.</li>
        <li>
          Images and video that SocialReins downloads from a link for a post are deleted once the post is done, and any left
          over are removed after 7 days. A file you upload from your device is kept for a day, then for as long as a post
          that uses it can still publish (not published yet, or with a failed target to retry), and is then deleted.
        </li>
        <li>
          If your team uses the API with an API token and an Idempotency-Key, we keep that key and our answer for 30 days.
        </li>
        <li>
          Records of webhook deliveries to your team&apos;s own address are deleted once they are over 30 days old and were delivered or given up on.
        </li>
        <li>
          Notes on why an automation did not run on a message are kept for 14 days, and at most 100 of each kind per
          automation.
        </li>
        <li>
          Backups: every 6 hours we save an encrypted copy of the database to Cloudflare R2. We keep every copy for 2
          days, then one a day until 14 days, then one a week until 30 days, and delete the rest. Data you delete stays in
          these copies until they expire, so up to 30 days. We use backups only to restore the service.
        </li>
      </ul>

      <h2>Your data: deleting and getting a copy</h2>
      <ul>
        <li>
          You can download a copy of your data yourself: sign in, open Profile, then Your data, then Download my data. It is
          one JSON file with your profile and, for each team you belong to, what your role in it may read. For a team owner or
          admin that is the team&apos;s posts, connected accounts (never their tokens), contacts and inbox messages. It never
          holds passwords, tokens or other members&apos; details, and it says what it leaves out. You can download one copy an
          hour.
        </li>
        <li>
          You can delete your account yourself: sign in, open Profile, then Your data, then Delete my account. You must have
          signed in within the last 10 minutes and type your email address. It happens at once and cannot be undone. It deletes
          your account, passkeys and sessions, and every team only you belong to, with its invitations, sets, connected
          accounts, posts, inbox, contacts and API tokens, and cancels that team&apos;s paid plan. A team with other members
          stays: you leave it and the API tokens you made there are deleted, and what you made there (posts, connected accounts) stays without your name. If you are its only owner, make someone else an owner or delete the team first. Posts already published on
          social networks stay there. We email you to confirm. Copies in our encrypted backups are removed within 30 days, and
          Stripe keeps its own payment records. We keep a hash of your email address (a pseudonym, not anonymous) so a free trial cannot be used twice, and a
          count of deleted accounts that holds no personal data.
        </li>
        <li>
          A team owner can delete a team on the Team page. That removes the team with its members, invitations, sets, connected
          accounts, posts, inbox, contacts and API tokens. It asks you to sign in again first, you cannot delete the last team
          you have. Its paid plan is cancelled at once, with no refund for the rest of the period.
        </li>
        <li>
          You can still ask by email: <ContactLink /> using the email address on your account to have your data deleted or to get
          a copy, for example if you cannot sign in or want something the download leaves out. We answer within 30 days and
          confirm when it is done. Step by step instructions are on the{" "}
          <Link href="/data-deletion" className={link}>
            Data Deletion
          </Link>{" "}
          page.
        </li>
      </ul>

      <h2>Self-hosted SocialReins</h2>
      <p>
        SocialReins is open source, so anyone can run their own copy. A self-hosted instance is controlled by its
        operator, not by Binary Labs LLC or Bytech, and this policy does not cover it. Ask that operator how they handle your data.
      </p>

      <h2>Changes</h2>
      <p>
        If this policy changes, we update the date at the top of this page. See also our <Link href="/terms" className="font-bold underline decoration-signal decoration-2 underline-offset-4 hover:text-signal-deep">Terms of Service</Link>.
      </p>
    </LegalPage>
  );
}
