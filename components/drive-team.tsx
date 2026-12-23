"use client";

import { useEffect, useId, useState } from "react";
import type { Failure } from "@/lib/auth";
import { useSession } from "@/components/app-shell";
import { disconnectDrive, DRIVE_TICK, DRIVE_WARNING, driveConnectUrl, driveLanding, driveMessages, forgetDriveStatus, getDriveStatus, setDriveEnabled, type DriveLanding, type DriveStatus } from "@/lib/drive";
import { isSelfHostedPage } from "@/lib/edition-client";
import { manages } from "@/lib/teams";
import { ConfirmDialog } from "@/components/dialog";
import { managersOnly, TabIntro } from "@/components/team-tabs";
import { isFailure, Status, useAction } from "@/components/team-ui";
import { LoadFailed } from "@/components/ui";

const date = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });
const card = "card grid min-w-0 grid-cols-1 gap-4 p-5";
const overrides: Partial<Record<Failure, string>> = driveMessages;

// The Google Drive tab of Team (owners and admins): the team's switch for picking videos from Google Drive, and the one Google account
// the team connects. Everything here is brain's /v1/team/media-drive.
export function TeamDrive() {
  const { user } = useSession();
  if (!manages(user.current_team.role)) return managersOnly;
  return <DrivePanel />;
}

function DrivePanel() {
  // undefined: loading.
  const [status, setStatus] = useState<DriveStatus | Failure | undefined>(undefined);
  const [landing, setLanding] = useState<DriveLanding | null>(null);
  const load = () => {
    forgetDriveStatus();
    return getDriveStatus().then(setStatus);
  };

  useEffect(() => {
    // Where brain's callback lands after Google: a note about how it went, shown once, then gone from the address.
    const found = driveLanding(window.location.search);
    if (found) window.history.replaceState(null, "", window.location.pathname);
    void load().then(() => found && setLanding(found));
  }, []);

  if (status === undefined) return <p role="status" className="text-ink-soft">Loading Google Drive...</p>;
  if (isFailure(status))
    return (
      <LoadFailed what="Google Drive" retry={() => void load()}>
        Google Drive couldn&apos;t be loaded. {overrides[status] ?? "Try again in a moment."}
      </LoadFailed>
    );
  return (
    <>
      <TabIntro>Let the people of this team pick videos from a Google Drive account when they write a post. The videos stay in Drive: SocialReins reads them when the post goes out and never keeps a copy.</TabIntro>
      {landing && (
        <p role={landing.ok ? "status" : "alert"} className={landing.ok ? "waitlist-done" : "waitlist-error"}>
          {landing.text}
        </p>
      )}
      {!status.offered ? (
        <section className={card} aria-labelledby="drive-off">
          <h2 id="drive-off" className="text-base font-semibold">{isSelfHostedPage() ? "Not set up on this server" : "Coming soon"}</h2>
          <p className="hint">
            {isSelfHostedPage()
              ? "Google Drive for media is optional, and this server has not set it up yet. Whoever runs the server can do it under Admin, Social apps, Google."
              : "Google Drive is not open on SocialReins Cloud yet. Until then, upload the file or paste a link to it."}
          </p>
        </section>
      ) : (
        <>
          <Switch status={status} onChanged={setStatus} />
          {status.enabled && <Connection status={status} onChanged={load} />}
        </>
      )}
    </>
  );
}

function Switch({ status, onChanged }: { status: DriveStatus; onChanged: (s: DriveStatus) => void }) {
  const { busy, problem, done, run } = useAction();
  const id = useId();
  return (
    <section aria-labelledby={id} className={card}>
      <div className="grid gap-0.5">
        <h2 id={id} className="text-base font-semibold">Google Drive for media</h2>
        <p className="hint">Off by default. Turning it on adds a Google Drive source next to Upload and Add image when a post is written.</p>
      </div>
      <label className="flex cursor-pointer items-center gap-2 font-medium">
        <input
          type="checkbox"
          checked={status.enabled}
          disabled={busy !== null}
          onChange={() =>
            run("switch", () => setDriveEnabled(!status.enabled), (s) => {
              forgetDriveStatus();
              onChanged(s);
              return s.enabled ? "Google Drive is on. Connect an account below." : "Google Drive is off for new posts. Posts that already use a Drive video still go out.";
            })
          }
        />
        Pick videos from Google Drive
      </label>
      <Status problem={problem} done={done} overrides={overrides} />
    </section>
  );
}

function Connection({ status, onChanged }: { status: DriveStatus; onChanged: () => Promise<unknown> }) {
  const id = useId();
  const [understood, setUnderstood] = useState(false);
  const [asking, setAsking] = useState(false);
  const { busy, problem, done, run } = useAction();

  async function remove() {
    await run("remove", disconnectDrive, () => {
      void onChanged();
      return "Google Drive is disconnected. Posts that use a video from it show a warning until the video is picked again from another connection.";
    });
    setAsking(false);
  }

  return (
    <section aria-labelledby={id} className={card}>
      <div className="grid gap-0.5">
        <h2 id={id} className="text-base font-semibold">The connected account</h2>
        <p className="hint">One Google account for the whole team. SocialReins asks Google only for the files that are picked, never for the rest of the Drive.</p>
      </div>
      {status.connected && (
        <div className="grid gap-1" data-testid="drive-account">
          <p className="font-bold">{status.account_email ?? "A Google account"}</p>
          {status.connected_at && <p className="hint">Connected on {date(status.connected_at)}.</p>}
          {status.needs_reconnect && (
            <p role="alert" className="waitlist-error">
              Google no longer lets SocialReins read this account. Connect it again. Until then people cannot pick videos, and posts that use one show a warning.
            </p>
          )}
        </div>
      )}
      <p role="note" className="card p-3 font-bold">{DRIVE_WARNING}</p>
      <label className="flex cursor-pointer items-start gap-2 font-medium">
        <input type="checkbox" className="mt-1" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
        {DRIVE_TICK}
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-primary btn-sm" disabled={!understood || busy !== null} onClick={() => window.location.assign(driveConnectUrl())}>
          {status.connected ? "Connect again or switch account" : "Connect Google Drive"}
        </button>
        {status.connected && (
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy !== null} onClick={() => setAsking(true)}>
            Disconnect
          </button>
        )}
      </div>
      <Status problem={problem} done={done} overrides={overrides} />
      {asking && (
        <ConfirmDialog title="Disconnect Google Drive?" action={["Yes, disconnect", "Disconnecting..."]} busy={busy === "remove"} problem={problem} overrides={overrides} onConfirm={remove} onClose={() => setAsking(false)}>
          People can no longer pick videos from this account, and posts that already use one show a warning and cannot be sent until the video is picked again. The Google account still lists SocialReins under its third party access until its owner removes it there.
        </ConfirmDialog>
      )}
    </section>
  );
}
