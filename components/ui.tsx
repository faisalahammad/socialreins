import type { ReactNode } from "react";
import { TeamLink as Link } from "@/components/team-link";
import { PageTitle } from "@/components/page-title";

// Line icons on a 24x24 grid, drawn for the app. Decorative: every icon sits next to text or an aria-label.
const paths = {
  posts: "M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5v-11ZM4 9.5h16M8.5 2.5v3M15.5 2.5v3M8 13h3M8 16.5h6",
  compose: "M11 4H6.5A2.5 2.5 0 0 0 4 6.5v11A2.5 2.5 0 0 0 6.5 20h11a2.5 2.5 0 0 0 2.5-2.5V13M17.6 3.9a2.1 2.1 0 0 1 3 3L12 15.5l-4 1 1-4 8.6-8.6Z",
  library: "M5 4.5h3v15H5v-15ZM10.5 4.5h3v15h-3v-15ZM16 5.3l2.9-.8 3.6 14.5-2.9.8L16 5.3Z",
  rss: "M5 4.5A14.5 14.5 0 0 1 19.5 19M5 11a8 8 0 0 1 8 8M5.75 18.25h.01",
  chart: "M5 20v-8M12 20V4M19 20v-11",
  lists: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  inbox: "M4 13.5 6.2 5.6A2 2 0 0 1 8.1 4h7.8a2 2 0 0 1 1.9 1.6L20 13.5v4A2.5 2.5 0 0 1 17.5 20h-11A2.5 2.5 0 0 1 4 17.5v-4ZM4 13.5h4.5l1 2.5h5l1-2.5H20",
  automations: "M13 3 5 13.5h6.5L10.5 21 19 10.5h-6.5L13 3Z",
  accounts: "M9.5 14.5a4.5 4.5 0 0 1 0-6.4l2-2a4.5 4.5 0 0 1 6.4 6.4l-1.2 1.2M14.5 9.5a4.5 4.5 0 0 1 0 6.4l-2 2a4.5 4.5 0 0 1-6.4-6.4l1.2-1.2",
  sets: "m12 3.5 8.5 4.5-8.5 4.5L3.5 8 12 3.5ZM3.5 12l8.5 4.5 8.5-4.5M3.5 16l8.5 4.5 8.5-4.5",
  team: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.3a6.5 6.5 0 0 1 3.5 5.7",
  security: "M14.5 9.5a5 5 0 1 0-4.1 4.9L12 16h2v2h2v2.5h4V17l-5.6-5.6c.07-.3.1-.6.1-.9ZM7.75 8.25h.01",
  flag: "M5.5 21V4.5M5.5 5h12.2a.8.8 0 0 1 .6 1.3L16 9.5l2.3 3.2a.8.8 0 0 1-.6 1.3H5.5",
  mail: "M5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5v-9A2.5 2.5 0 0 1 5.5 5ZM3.5 7.5l8.5 6 8.5-6",
  database: "M12 10.5c4.4 0 8-1.3 8-3s-3.6-3-8-3-8 1.3-8 3 3.6 3 8 3ZM4 7.5v9c0 1.7 3.6 3 8 3s8-1.3 8-3v-9M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
  card: "M5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5v-9A2.5 2.5 0 0 1 5.5 5ZM3 10h18M6.5 15h3",
  admin: "M12 3 4.5 6v5.5c0 4.5 3.2 8 7.5 9.5 4.3-1.5 7.5-5 7.5-9.5V6L12 3ZM9 12l2 2 4-4",
  key: "M8 20a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM11.2 12.3 20 3.5M16.5 7l2.5 2.5M14 9.5l2 2",
  lock: "M6.5 10.5h11A1.5 1.5 0 0 1 19 12v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19v-7a1.5 1.5 0 0 1 1.5-1.5ZM8 10.5V7.5a4 4 0 0 1 8 0v3M12 14v3",
  keyboard: "M3.5 6.5h17A1.5 1.5 0 0 1 22 8v8a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 16V8a1.5 1.5 0 0 1 1.5-1.5ZM5.5 10h.01M9 10h.01M12.5 10h.01M16 10h.01M19 10h.01M5.5 13.5h.01M9 13.5h.01M12.5 13.5h.01M16 13.5h.01M8 16.5h8",
  edit: "M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4ZM13.5 6.5l4 4",
  plus: "M12 5v14M5 12h14",
  left: "m14.5 6-6 6 6 6",
  right: "m9.5 6 6 6-6 6",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6 6 18",
  settings: "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-2.8 1.17V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-2.8-1.17l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 3.3 14H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.17-2.8l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 10 3.09V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 2.8 1.17l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 20.91 10H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z",
  image: "M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5v-11ZM4 16l4.5-4.5L14 17M13 13l2.5-2.5L20 15M15.5 8.5h.01",
  out: "M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14M10 16l-4-4 4-4M6 12h10",
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3c2.4 2.5 3.6 5.5 3.6 9s-1.2 6.5-3.6 9c-2.4-2.5-3.6-5.5-3.6-9S9.6 5.5 12 3Z",
  external: "M14 4h6v6M20 4l-9 9M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10",
  trash: "M4.5 7h15M10 11v6M14 11v6M6.5 7l1 12.5A1.5 1.5 0 0 0 9 21h6a1.5 1.5 0 0 0 1.5-1.5l1-12.5M9.5 7V4.5A1.5 1.5 0 0 1 11 3h2a1.5 1.5 0 0 1 1.5 1.5V7",
  copy: "M9 9h9.5A1.5 1.5 0 0 1 20 10.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 8 19.5v-9A1.5 1.5 0 0 1 9.5 9M16 9V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7.5V12l3 2",
  repeat: "M17 2.5 20.5 6 17 9.5M3.5 11V9.5A3.5 3.5 0 0 1 7 6h13.5M7 21.5 3.5 18 7 14.5M20.5 13v1.5A3.5 3.5 0 0 1 17 18H3.5",
  send: "M20.5 3.5 10 14M20.5 3.5 14 20.5l-4-6.5-6.5-4 17-6.5Z",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20.5a7.5 7.5 0 0 1 15 0",
  fingerprint: "M5.5 9.5a7 7 0 0 1 13 0M4.5 14a8 8 0 0 1 .3-3M19.5 14.5c.2-1 .2-2 .1-3M8.5 19.5a10 10 0 0 0 1-4.5v-3a2.5 2.5 0 0 1 5 0v1.5M12 12v3a13 13 0 0 1-1.5 6M14.5 17a17 17 0 0 1-.8 3.5M17 12v2a17 17 0 0 1-.5 4M7 12v2.5a7 7 0 0 1-.7 3",
  down: "m6 9.5 6 6 6-6",
  home: "M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5H15V15h-6v5.5H5.5A1.5 1.5 0 0 1 4 19v-8.5Z",
  check: "m5 12.5 4.5 4.5L19 7.5",
  download: "M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 19.5h14",
  upload: "M12 15V4M7.5 8.5 12 4l4.5 4.5M5 19.5h14",
  sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2.5v2M12 19.5v2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M2.5 12h2M19.5 12h2M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4",
  moon: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z",
  monitor: "M3.5 6A1.5 1.5 0 0 1 5 4.5h14A1.5 1.5 0 0 1 20.5 6v9a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 15V6ZM8.5 20h7M12 16.5V20",
  comment: "M5 5h14a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 17h-6.5L8 20.5V17H5a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 5 5Z",
  quote: "M9.5 6.5H6A1.5 1.5 0 0 0 4.5 8v3A1.5 1.5 0 0 0 6 12.5h1.5c0 2.2-1 3.4-2.5 4M19.5 6.5H16A1.5 1.5 0 0 0 14.5 8v3a1.5 1.5 0 0 0 1.5 1.5H17.5c0 2.2-1 3.4-2.5 4",
  mention: "M16 12a4 4 0 1 0-8 0 4 4 0 0 0 8 0Zm0 0v1.5a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-3.5 7.1",
  follower: "M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM3.5 20a6.5 6.5 0 0 1 13 0M19 8v6M16 11h6",
  story: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 8.5v7M8.5 12h7",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4",
  book: "M5 4.5h10.5A2.5 2.5 0 0 1 18 7v13H7.5A2.5 2.5 0 0 1 5 17.5v-13ZM5 17.5A2.5 2.5 0 0 1 7.5 15H18M9 8.5h5",
  help: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.8M12 16.5h.01",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5.5M12 7.5h.01",
  pulse: "M3 12h4l2.5-6 4 12 2.5-6h5",
  // Three small rings that the stroke fills in: a dot of a single point drew about 1 px at size-4 and read as faint.
  more: "M5.5 11a1 1 0 1 1 0 2a1 1 0 1 1 0-2ZM12 11a1 1 0 1 1 0 2a1 1 0 1 1 0-2ZM18.5 11a1 1 0 1 1 0 2a1 1 0 1 1 0-2Z",
  warning: "M12 4 2.75 19.5h18.5L12 4ZM12 10v4.5M12 17.25h.01",
  heart: "M12 20.5S4 15.2 4 9.5A4.5 4.5 0 0 1 12 6.8 4.5 4.5 0 0 1 20 9.5C20 15.2 12 20.5 12 20.5Z",
  tag: "M3.5 11.6V5a1.5 1.5 0 0 1 1.5-1.5h6.6a1.5 1.5 0 0 1 1.06.44l7.4 7.4a1.5 1.5 0 0 1 0 2.12l-6.6 6.6a1.5 1.5 0 0 1-2.12 0l-7.4-7.4a1.5 1.5 0 0 1-.44-1.06ZM8 8h.01",
  sliders: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5",
  sparkle: "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3ZM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z",
  sidebar: "M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5v-11ZM9.5 4v16",
  phone: "M8.5 3h7A1.5 1.5 0 0 1 17 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 19.5v-15A1.5 1.5 0 0 1 8.5 3ZM10.5 18h3",
  android: "M5 17a7 7 0 0 1 14 0H5ZM8 7l1.6 2.8M16 7l-1.6 2.8M9.25 13.75h.01M14.75 13.75h.01",
  laptop: "M5.5 5h13A1.5 1.5 0 0 1 20 6.5V15H4V6.5A1.5 1.5 0 0 1 5.5 5ZM2.5 18.5h19",
  panes: "M4 5.6 11 4.5v7H4V5.6ZM13 4.2l7-1.1v8.4h-7V4.2ZM4 13.5h7v7l-7-1.1v-5.9ZM13 13.5h7v8.4l-7-1.1v-7.3Z",
  terminal: "M5.5 5h13A1.5 1.5 0 0 1 20 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5v-11A1.5 1.5 0 0 1 5.5 5ZM7.5 9.5l3 2.5-3 2.5M12.5 15h4",
  share: "M12 15V3.5M8 7.5l4-4 4 4M8 10.5H6.5A1.5 1.5 0 0 0 5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7a1.5 1.5 0 0 0-1.5-1.5H16",
  plusSquare: "M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5v-11ZM12 8.5v7M8.5 12h7",
  dots: "M12 5.5h.01M12 12h.01M12 18.5h.01",
  pin: "M12 17v4.5M9 10.8a2 2 0 0 1-1.1 1.8l-1.8.9A2 2 0 0 0 5 15.2V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.8a2 2 0 0 0-1.1-1.7l-1.8-.9a2 2 0 0 1-1.1-1.8V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1v3.8Z",
  thumbUp: "M7 10v11.5M15 5.9 14 10h5.8a2 2 0 0 1 1.9 2.6l-2.3 8a2 2 0 0 1-1.9 1.4H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.8a2 2 0 0 0 1.8-1.1L12 2a3.1 3.1 0 0 1 3 3.9Z",
  thumbDown: "M17 14V2.5M9 18.1l1-4.1H4.2a2 2 0 0 1-1.9-2.6l2.3-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.8a2 2 0 0 0-1.8 1.1L12 22a3.1 3.1 0 0 1-3-3.9Z",
};
export type IconName = keyof typeof paths;

export function Icon({ name, className = "size-5" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}

// A loading placeholder the size its classes give it (`.skeleton` in globals.css). Decorative: say "Loading" beside it.
export const Skeleton = ({ className = "" }: { className?: string }) => <span aria-hidden="true" className={`skeleton ${className}`} />;

// Placeholder rows while a list loads: `rows` lines the height of the real ones (`tall`: two lines each), named for screen readers by `label`.
// Without a label they are decoration, for a page that says "Loading" once for several blocks.
export function SkeletonRows({ label, rows = 4, tall, className = "card" }: { label?: string; rows?: number; tall?: boolean; className?: string }) {
  return (
    <div role={label ? "status" : undefined} aria-hidden={label ? undefined : true} className={`${className} divide-y divide-[var(--line-soft)]`}>
      {label && <span className="sr-only">{label}</span>}
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={`grid content-center gap-2 px-4 ${tall ? "h-16" : "h-11"}`}>
          <Skeleton className={`h-3.5 ${i % 2 ? "w-1/2" : "w-2/3"}`} />
          {tall && <Skeleton className="h-3.5 w-4/5" />}
        </div>
      ))}
    </div>
  );
}

// A load that failed: what failed in plain words (the children) and Retry, named by `what` for screen readers ("Retry posts").
export function LoadFailed({ what, retry, children, className = "card px-4 py-3" }: { what: string; retry: () => void; children: ReactNode; className?: string }) {
  return (
    <div role="alert" className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 ${className}`}>
      <p className="waitlist-error">{children}</p>
      <button type="button" className="btn btn-secondary btn-sm" onClick={retry}>
        Retry<span className="sr-only"> {what}</span>
      </button>
    </div>
  );
}

// Nothing to show yet: one sentence in bold, an optional line of help and the page's main action.
export function EmptyState({ title, children, action, className = "card p-5" }: { title: ReactNode; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={`enter flex flex-wrap items-center justify-between gap-x-4 gap-y-3 ${className}`}>
      <p className="min-w-0 flex-1 basis-60">
        <strong className="block">{title}</strong>
        {children && <span className="text-ink-soft">{children}</span>}
      </p>
      {action}
    </div>
  );
}

// What a capped list says when brain's cap leaves rows out: the rows shown are the newest, so
// what is missing is older. `""` while everything fits, so the page stays as it was.
export function cappedLine(shown: number, total: number, noun: string): string {
  if (total <= shown) return "";
  const n = (x: number) => x.toLocaleString();
  const hidden = total - shown;
  const one = hidden === 1;
  return `Showing the ${n(shown)} newest of ${n(total)} ${noun}. ${n(hidden)} older ${one ? noun.slice(0, -1) : noun} ${one ? "is" : "are"} not shown.`;
}

// A page's title, shown in the top bar (`PageTitle`), with its main action on the right of the page.
// `back` is the page one level up: a crumb in the top bar, and a link on the page on phones, where the bar has no room for it.
export function PageHeader({ title, back, children }: { title: string; back?: { href: string; label: string }; children?: ReactNode }) {
  return (
    <>
      <PageTitle title={title} back={back} />
      {back && (
        <Link href={back.href} className={`flex items-center gap-1 text-sm font-bold text-ink-soft hover:text-ink sm:hidden ${children ? "mb-1" : "mb-6"}`}>
          <Icon name="left" className="size-4" />
          {back.label}
        </Link>
      )}
      {children && <div className="mb-6 flex flex-wrap items-center justify-end gap-2">{children}</div>}
    </>
  );
}
