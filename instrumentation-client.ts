import { browserDsn } from "@/lib/error-tracking-browser";
import { sentryOptions } from "@/lib/error-tracking";

// Browser errors that are thrown outside React, or reach an error page (lib/report-error.ts). Off without a DSN, which /config.js hands
// over at run time (saved in the admin panel; SocialReins Cloud's legacy server SENTRY_DSN follows it there too). The SDK loads after the page is up, and only
// with a DSN: a server without one ships none of it to the browser.
const dsn = browserDsn();
if (dsn) void import("@sentry/nextjs").then((sentry) => sentry.init(sentryOptions(dsn, process.env.NEXT_PUBLIC_COMMIT)));
