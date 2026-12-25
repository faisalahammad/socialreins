import type { Metadata } from "next";
import { isSelfHosted } from "@/lib/edition-server";
import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { HostedLink } from "@/components/hosted-link";
import { ContactLink, LegalPage } from "@/components/legal-page";

export const metadata: Metadata = pageMetadata("/terms");

export default async function Terms() {
  // These are the hosted service's terms; a self-hosted install shows them until its operator sets its own (admin, Settings, Server).
  const own = await isSelfHosted();
  return (
    <LegalPage title="Terms of Service" updated="25 December 2026">
      <p>
        These terms cover the hosted SocialReins service at socialreins.com, run by Binary Labs LLC, a company in Wyoming, United States, and built and supported by Bytech, a company in Bangladesh. In these terms, &quot;we&quot; means Binary Labs LLC. By creating an account or
        using the service, you agree to them. If you have a question, <ContactLink />.
      </p>

      <h2>The software</h2>
      <p>
        SocialReins is open-source software. The code is offered under its license, and the service is provided as is,
        without warranties of any kind. We work to keep it running and your data safe, but we can&apos;t promise it will
        always be available or free of errors, and we are not liable for losses from using it, as far as the law allows.
      </p>

      <h2>Your account</h2>
      <p>
        Keep your sign-in methods to yourself and tell us if you think someone else got into your account. You are
        responsible for what your team publishes through SocialReins, and you must have the right to use every social
        account you connect.
      </p>

      <p>
        An AI reply is written by a model from the instructions you give it, so it can be wrong. Check what your
        instructions produce before you switch one on: you are responsible for what it sends in your team&apos;s name. If you
        add your own AI key, the provider&apos;s terms and charges apply to you.
      </p>

      <h2>Acceptable use</h2>
      <ul>
        <li>Follow the rules of every platform you post to, such as Bluesky&apos;s.</li>
        <li>No spam, harassment, illegal content, or content that infringes other people&apos;s rights.</li>
        <li>No attempts to break, overload or get around the limits of the service or other people&apos;s accounts.</li>
        <li>
          A public page of a post (a link under socialreins.com/p/) must not carry phishing, scams, spam or illegal content. Anyone
          can report a page from the page itself, and we may take a page down without notice.
        </li>
      </ul>

      <h2>YouTube</h2>
      <p>
        SocialReins uses YouTube API Services. By connecting a YouTube channel or using any YouTube feature of SocialReins, you
        agree to be bound by the{" "}
        <a href="https://www.youtube.com/t/terms" className="font-bold underline decoration-signal decoration-2 underline-offset-4 hover:text-signal-deep">
          YouTube Terms of Service
        </a>
        .
      </p>

      <h2>Ending an account</h2>
      <p>
        You can stop using SocialReins at any time and ask us to delete your account by email. We may suspend or close
        an account that breaks these terms or puts the service or other people at risk, and we will tell you why when we
        can.
      </p>

      <h2>Plans and payment</h2>
      <p>
        The hosted service is a paid subscription, open by invitation for now. The plans and their prices, in US
        dollars, are on the{" "}
        <HostedLink own={own} href="/pricing" className="font-bold underline decoration-signal decoration-2 underline-offset-4 hover:text-signal-deep">
          pricing page
        </HostedLink>
        . A team&apos;s first plan starts with a 7-day free trial. After the trial, the plan is charged at the start
        of each month or year and renews on its own until it is cancelled. Payments are handled by Stripe; we never see
        or store your full card number. You can run SocialReins yourself instead; the software is free and open source.
      </p>
      <p>
        Posting to X uses prepaid credits, because X charges for each post sent through its API. One credit is one
        post, each part of a thread counts, and credits never expire.
      </p>
      <p>
        If a renewal payment fails, Stripe tries the card again for up to 7 days and the team keeps working meanwhile.
        If it still fails, the subscription ends: scheduled posts stop publishing, but nothing is deleted, and choosing a
        plan again picks up where you left off.
      </p>

      <h2>Cancelling and refunds</h2>
      <p>
        The team owner can cancel at any time from the Billing page. The plan keeps working until the end of the period
        already paid for and is not renewed. We do not refund payments for a period already started, or credit packs,
        because the free trial is the time to try SocialReins. If you are charged twice or by our mistake, we refund
        it; <ContactLink />. This does not limit any right to a refund that the law where you live gives you.
      </p>

      <h2>Changes</h2>
      <p>
        We may update these terms. When we do, we change the date at the top of this page. Our{" "}
        <Link href="/privacy" className="font-bold underline decoration-signal decoration-2 underline-offset-4 hover:text-signal-deep">
          Privacy Policy
        </Link>{" "}
        explains how your data is handled, including by Bytech.
      </p>
    </LegalPage>
  );
}
