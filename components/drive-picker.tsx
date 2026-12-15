"use client";

import { useEffect, useId, useRef, useState } from "react";
import { isRefused } from "@/lib/auth";
import { DRIVE_WARNING, driveMessages, driveStatusOnce, getDrivePicker, resolveDriveFile, type DrivePicker as PickerToken } from "@/lib/drive";
import { closeDialog, Dialog } from "@/components/dialog";
import { isFailure } from "@/components/team-ui";
import { Icon } from "@/components/ui";

// Google Drive as a source of the composer's media. The button is there only when the team's Google Drive is on and connected (brain's
// /v1/team/media-drive says `available`). Google's own Picker script is loaded when the dialog is opened, never before, and on no other page.
const PICKER_SCRIPT = "https://apis.google.com/js/api.js";
const VIDEOS = "video/mp4,video/quicktime";

type PickerResult = { action: string; docs?: { id: string }[] };
type View = { setMimeTypes(types: string): View };
type Picker = { setVisible(on: boolean): void; dispose(): void };
type Builder = {
  addView(view: View): Builder;
  setTitle(title: string): Builder;
  setOAuthToken(token: string): Builder;
  setDeveloperKey(key: string): Builder;
  setAppId(id: string): Builder;
  setCallback(cb: (r: PickerResult) => void): Builder;
  build(): Picker;
};
type PickerApi = {
  picker: {
    Action: { PICKED: string; CANCEL: string };
    ViewId: { DOCS_VIDEOS: string };
    DocsView: new (view: string) => View;
    PickerBuilder: new () => Builder;
  };
};
declare global {
  interface Window {
    gapi?: { load(name: string, options: { callback: () => void; onerror?: () => void }): void };
    google?: PickerApi;
  }
}

let loading: Promise<void> | null = null;
// Loads Google's script once, then its picker module.
function loadPicker(): Promise<void> {
  if (window.google?.picker) return Promise.resolve();
  loading ??= new Promise<void>((done, fail) => {
    const ready = () => (window.gapi ? window.gapi.load("picker", { callback: () => done(), onerror: () => fail(new Error("picker")) }) : fail(new Error("gapi")));
    if (window.gapi) return ready();
    const script = document.createElement("script");
    script.src = PICKER_SCRIPT;
    script.async = true;
    script.onload = ready;
    script.onerror = () => fail(new Error("script"));
    document.head.appendChild(script);
  }).catch((e) => {
    // A failed load is tried again on the next open.
    loading = null;
    throw e;
  });
  return loading;
}

// Whether the composer offers Google Drive now.
export function useDriveAvailable(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    void driveStatusOnce().then((s) => live && setOn(!isFailure(s) && s.available));
    return () => void (live = false);
  }, []);
  return on;
}

// The button, its dialog and what follows a pick. The dialog says who can use the account's files and opens Google's Picker; the Picker is Google's
// own window above the page, so the dialog closes as it opens, and the same warning is the Picker's title. `remaining` is how many more files the
// post takes; `onPick` gets the addresses to add to its media.
export function DrivePickerButton({ remaining, of, onPick }: { remaining: number; of: string; onPick: (urls: string[]) => void }) {
  const available = useDriveAvailable();
  const [asking, setAsking] = useState(false);
  // What is going on or went wrong after the dialog: a line under the buttons.
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);
  const picker = useRef<Picker | null>(null);
  useEffect(() => () => picker.current?.dispose(), []);
  if (!available) return null;

  async function check(fileId: string) {
    setNote({ text: "Checking the video with Google Drive...", ok: true });
    const r = await resolveDriveFile(fileId);
    if (isRefused(r)) return setNote({ text: r.detail ?? driveMessages[r.failure] ?? "Google Drive could not use that file. Try again in a moment.", ok: false });
    setNote(null);
    onPick([r.url]);
  }

  function show(token: PickerToken) {
    const g = window.google!.picker;
    const videos = new g.DocsView(g.ViewId.DOCS_VIDEOS).setMimeTypes(VIDEOS);
    picker.current?.dispose();
    picker.current = new g.PickerBuilder()
      .addView(videos)
      .setTitle(DRIVE_WARNING)
      .setOAuthToken(token.access_token)
      .setDeveloperKey(token.api_key)
      .setAppId(token.app_id)
      .setCallback((r) => {
        if (r.action === g.Action.PICKED && r.docs?.[0]) void check(r.docs[0].id);
      })
      .build();
    picker.current.setVisible(true);
  }

  // Loads Google's script and asks brain for a token; the dialog stays up (with its reason) until the Picker is on screen.
  async function open(fail: (text: string) => void) {
    try {
      const [token] = await Promise.all([getDrivePicker(), loadPicker()]);
      if (isFailure(token)) return fail(driveMessages[token] ?? "Google Drive could not be opened. Try again in a moment.");
      show(token);
      setNote(null);
      setAsking(false);
    } catch {
      fail("Google's file picker could not be loaded. Check your connection, or an ad blocker, and try again.");
    }
  }

  return (
    <>
      <button type="button" className="btn btn-secondary btn-sm justify-self-start" disabled={remaining < 1} onClick={() => setAsking(true)}>
        <Icon name="image" className="size-4" />
        Google Drive<span className="sr-only">{of}</span>
      </button>
      {asking && <DriveDialog of={of} open={open} onClose={() => setAsking(false)} />}
      {note && (
        <p role={note.ok ? "status" : "alert"} className={`basis-full ${note.ok ? "hint" : "waitlist-error"}`}>
          {note.text}
        </p>
      )}
    </>
  );
}

function DriveDialog({ of, open, onClose }: { of: string; open: (fail: (text: string) => void) => Promise<void>; onClose: () => void }) {
  const id = useId();
  const [opening, setOpening] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function go() {
    setProblem(null);
    setOpening(true);
    await open((text) => setProblem(text));
    setOpening(false);
  }

  return (
    <Dialog title={`Pick a video from Google Drive${of}`} onClose={onClose}>
      <p id={`${id}-warning`} role="note" className="card p-3 font-bold">
        {DRIVE_WARNING}
      </p>
      <p className="hint">The video stays in Google Drive. SocialReins reads it when the post goes out and keeps no copy.</p>
      {problem && (
        <p role="alert" className="waitlist-error">
          {problem}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary btn-sm" aria-describedby={`${id}-warning`} disabled={opening} onClick={() => void go()}>
          {opening ? "Opening Google Drive..." : "Open Google Drive"}
        </button>
        <button type="button" className="btn btn-quiet btn-sm" onClick={closeDialog}>
          Cancel
        </button>
      </div>
    </Dialog>
  );
}
