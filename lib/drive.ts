import { api, apiDetail, getTabTeam, type Failure, type Refused } from "@/lib/auth";
import { apiUrl } from "@/lib/waitlist";

// Google Drive for media (brain's /v1/team/media-drive, decision 0047): a team connects one Google account, and the people who
// compose pick videos from it in Google's own Picker. The files stay in Drive; brain reads them when a post goes out.

export type DriveStatus = {
  // The server has the Google app, the Picker key and the project number.
  offered: boolean;
  // The team's switch, off until an owner or admin turns it on.
  enabled: boolean;
  connected: boolean;
  // Google refused the connection: connect again.
  needs_reconnect: boolean;
  account_email: string | null;
  connected_at: string | null;
  // The composer offers Google Drive only when this is true.
  available: boolean;
  can_manage: boolean;
};
export type DrivePicker = { access_token: string; expires_in: number; api_key: string; app_id: string };
export type DriveFile = { url: string; file_id: string; size: number; content_type: string; duration_ms: number | null };

// Said before anyone connects an account, and again above the Picker. The words are fixed: the whole team can use what the account can pick.
export const DRIVE_WARNING = "Everyone in this team can use files from this Google Drive account. Connect an account that holds only files your team may use.";
export const DRIVE_TICK = "I understand my whole team can use this account's files";

// The composer asks for the status in every media box, so one answer is kept for a minute per team; changing the switch or the connection forgets it.
let seen: { team: string | null; at: number; status: Promise<DriveStatus | Failure> } | null = null;
export const forgetDriveStatus = () => void (seen = null);
export const getDriveStatus = () => api<DriveStatus>("/v1/team/media-drive");
export function driveStatusOnce(): Promise<DriveStatus | Failure> {
  const team = getTabTeam();
  if (!seen || seen.team !== team || Date.now() - seen.at > 60_000) seen = { team, at: Date.now(), status: getDriveStatus() };
  return seen.status;
}
export const setDriveEnabled = (enabled: boolean) => api<DriveStatus>("/v1/team/media-drive", "PUT", { enabled });
export const disconnectDrive = () => api("/v1/team/media-drive/connection", "DELETE");
export const getDrivePicker = () => api<DrivePicker>("/v1/team/media-drive/picker");
// Checks the picked file and gives the address to put in the post's media. A refusal says why in words (an MP4 or MOV only, no size, gone).
export const resolveDriveFile = (fileId: string): Promise<DriveFile | Refused> => apiDetail<DriveFile>("/v1/team/media-drive/files", "POST", { file_id: fileId }, 40_000);

// brain checks the session and the role and connects the team this tab is on (the code rides in the query, as for an account).
export const driveConnectUrl = () => {
  const team = getTabTeam();
  return `${apiUrl}/connections/drive/redirect${team ? `?team=${encodeURIComponent(team)}` : ""}`;
};

// A post names a file that stays in Drive by brain's own address, `<brain>/media/remote/drive/<connection>/<file id>`.
const remoteFile = /\/media\/remote\/drive\/[0-9a-f-]{36}\/[A-Za-z0-9_-]+$/i;
export const isDriveFile = (url: string) => {
  try {
    return remoteFile.test(new URL(url).pathname);
  } catch {
    return false;
  }
};

// What brain's callback put in the URL: ?connected=drive, or ?connect_error=<code>&provider=drive.
export type DriveLanding = { ok: boolean; text: string };
export function driveLanding(search: string): DriveLanding | null {
  const q = new URLSearchParams(search);
  if (q.get("connected") === "drive") return { ok: true, text: "Connected. Everyone in this team can now pick videos from this Google Drive account when they write a post." };
  const error = q.get("connect_error");
  if (!error || q.get("provider") !== "drive") return null;
  return { ok: false, text: connectErrors[error] ?? "Google Drive could not be connected. Try again in a moment." };
}
const connectErrors: Record<string, string> = {
  drive_off: "Turn Google Drive on for the team first, then connect an account.",
  missing_scopes: "Tick the permission to see and manage the files you pick when Google asks. It is the only one needed.",
  not_configured: "Google Drive is not set up on this server. An admin sets it up under Admin, Social apps.",
  unauthorized: "Your session ended. Sign in again, then connect Google Drive.",
  forbidden: "Only team owners and admins can connect Google Drive.",
  rate_limited: "Too many connection attempts. Wait a while, then try again.",
  expired: "That attempt ran out or was started in another browser. Connect again.",
  cancelled: "Connecting was cancelled. Nothing changed.",
};

export const driveMessages: Partial<Record<Failure, string>> = {
  drive_not_offered: "Google Drive is not set up on this server. An admin sets it up under Admin, Social apps.",
  drive_unavailable: "Google Drive is not on for this team, or its connection needs to be made again. An owner or admin can fix it under Team, Google Drive.",
  drive_unreachable: "Google Drive could not be reached. Try again in a moment.",
  invalid_file: "That file cannot be used.",
  media_source_unreadable: "Google Drive cannot hand out that video. Check that it is an MP4 or MOV and that the connected account can open it.",
};
