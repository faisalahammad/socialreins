"use client";

import { useId, useState, type FormEvent } from "react";
import { AdminSettingsGroup } from "@/components/admin-settings-group";
import { Status, useAction } from "@/components/team-ui";
import { SENTRY_DSN_KEY, testErrorTracking, type ErrorTrackingChecked, type ServerSettingGroup } from "@/lib/admin";
import { sendBrowserTestError, type BrowserTest } from "@/lib/browser-test-error";
import { browserDsn } from "@/lib/error-tracking-browser";

const DSN_HELP = "https://docs.sentry.io/concepts/key-terms/dsn-explainer/";

const link = "underline decoration-2 underline-offset-4";

// The words for the browser's half of the test, so a failure says what to try.
export function browserTestText(r: BrowserTest): string {
  if (r.ok) return `The browser's test error was accepted by Sentry (id ${r.eventId}).`;
  if (r.reason === "off") return "The browser has no address to report to yet. Reload this page after saving, then try again.";
  if (r.reason === "refused") return `Sentry refused the browser's test error (it answered ${r.status}). Check that the DSN is copied whole and that the project accepts events.`;
  return "The browser could not reach Sentry. An ad blocker or this page's security policy may be stopping it. If you just saved, reload this page and try again.";
}

// What the API server's half says: where it went, the id to look for, and whether the server already runs with that address.
export const brainTestText = (r: ErrorTrackingChecked) =>
  `The API server's test error was accepted by ${r.host} (id ${r.event_id}).${r.running ? "" : " The API server starts reporting its own errors after its next restart."}`;

// Where the browser should send its test: the address just saved, else the one this page was given.
export function browserTestDsn(g: ServerSettingGroup): string | null {
  const s = g.settings.find((x) => x.key === SENTRY_DSN_KEY);
  return s?.source === "saved" ? s.value : (browserDsn() ?? s?.value ?? null);
}

function WhatIsSent() {
  const id = useId();
  return (
    <section aria-labelledby={id} className="card grid gap-3 p-5">
      <h2 id={id} className="font-display text-lg font-extrabold tracking-tight">
        What is sent
      </h2>
      <p>
        Nothing, until you save an address above. With one, the API server, the website and your visitors&apos; browsers report to it when something breaks. A report
        has the error message, where in the code it happened, which version of SocialReins was running, and the page address without anything after a ?.
      </p>
      <p>
        It leaves out request details, cookies, who was signed in, your posts, comments and messages, and it records no traces or recordings. An error message can
        still, rarely, quote a value such as an email address. The API server sends at most 20 reports a minute. Browsers send their reports straight to your Sentry
        address, and nothing goes to SocialReins.
      </p>
      <p>
        <a href={DSN_HELP} target="_blank" rel="noopener noreferrer" className={link}>
          What is a DSN? (Sentry&apos;s guide)
        </a>
      </p>
    </section>
  );
}

function TestError({ g }: { g: ServerSettingGroup }) {
  const id = useId();
  const tried = useAction();
  const [browser, setBrowser] = useState<BrowserTest | "working" | null>(null);
  const on = g.configured === true;

  async function onTest(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBrowser(null);
    await tried.run("test", testErrorTracking, brainTestText);
    setBrowser("working");
    setBrowser(await sendBrowserTestError(browserTestDsn(g)));
  }

  return (
    <form onSubmit={onTest} aria-labelledby={id} className="card grid gap-3 p-5">
      <h2 id={id} className="font-display text-lg font-extrabold tracking-tight">
        Send a test error
      </h2>
      <p>
        Sends one clearly marked error from the API server and one from this browser to your Sentry project, and says whether Sentry took each. Look for
        &quot;SocialReins test error&quot; in the project&apos;s issues.
      </p>
      <Status
        problem={tried.problem}
        done={tried.done}
        overrides={{
          error_tracking_off: "Error tracking is off, so there is nothing to test. Save a DSN first.",
          sentry_failed: "Sentry did not take the test error. Check that the DSN is copied whole, that the project accepts events, and that this server can reach Sentry.",
        }}
      />
      {browser && (
        <p role="status" data-testid="browser-test" className={typeof browser !== "string" && !browser.ok ? "waitlist-error" : undefined}>
          {browser === "working" ? "Testing the browser..." : browserTestText(browser)}
        </p>
      )}
      <div>
        <button type="submit" className="btn btn-secondary btn-sm" disabled={tried.busy !== null || browser === "working" || !on}>
          {tried.busy === "test" ? "Sending..." : "Send a test error"}
        </button>
        {!on && <p className="hint mt-2">Save a DSN first. While error tracking is off, nothing is sent.</p>}
      </div>
    </form>
  );
}

export function AdminMonitoring() {
  return (
    <AdminSettingsGroup
      group="monitoring"
      toggles={["monitoring.update_check"]}
      intro={
        <>
          New releases: the switch Look for new releases, below, is off by default. Turned on, once a day your API server makes one request to GitHub for the newest
          SocialReins release and the Overview says when a newer one is out. Only this one request is made: nothing about your install is sent, and while the switch is off
          nothing is requested.
          <br />
          Error tracking is optional and off by default: nothing is sent anywhere unless you set a Sentry address here. Sentry (sentry.io, or a service that works the
          same, such as GlitchTip) tells you when the server or a browser hits an error, with where in the code it happened. Skip this page if you do not want it.
        </>
      }
      badge={(g) => (g.configured ? { text: `On, reports go to ${g.provider ?? "your Sentry project"}`, on: true } : { text: "Error tracking is off. Nothing is sent anywhere.", on: false })}
      steps={[
        <>
          Make a project in{" "}
          <a href="https://sentry.io" target="_blank" rel="noopener noreferrer" className={link}>
            Sentry
          </a>{" "}
          (the free plan is enough), or use your own Sentry-compatible server.
        </>,
        <>
          In the project, open <span className="font-mono">Settings, Client Keys (DSN)</span> and copy the DSN.{" "}
          <a href={DSN_HELP} target="_blank" rel="noopener noreferrer" className={link}>
            Where to find it
          </a>
          .
        </>,
        <>Paste it below and press Save. The website and browsers use it within a minute. The API server uses it after its next restart.</>,
        <>Press Send a test error to check it works. Leave the box empty and press Save to turn error tracking off again.</>,
      ]}
      placeholders={{ [SENTRY_DSN_KEY]: "https://abc123@o1.ingest.sentry.io/2" }}
      overrides={{ invalid_value: "That is not a Sentry DSN. Copy it whole from the project's Client Keys (DSN) page: it starts with https:// and ends with the project number." }}
      restartNote={{
        pending: "You changed the DSN. The website and browsers follow it within a minute. The API server uses it after its next restart.",
        saved: "Saved. The website and browsers use it within a minute. Restart the API server for it to report too.",
      }}
      after={(g) => (
        <>
          <WhatIsSent />
          <TestError g={g} />
        </>
      )}
    />
  );
}
