// How an identifier that looks like a key is shortened on a screen that may be recorded: the middle goes, the start and the end stay
// (`https://0123…cdef@o1.ingest.sentry.io/2`). It is for public identifiers (a Sentry DSN, an OAuth client ID, a Stripe price ID, a
// Turnstile site key, a storage endpoint with an account ID in it), which may be shown but need not be shown in full by default.
// A real secret is never shortened here: brain never sends one, only its own mask (`••••••••ab12`).

// The shortest text that is shortened: anything under it is a name, not a key.
const MIN = 12;
const ELLIPSIS = "…";

// One word of the kind a key is: no spaces. A long one keeps its first four and last four characters.
export function shortenToken(token: string): string {
  const chars = Array.from(token);
  if (chars.length < MIN || /\s/.test(token)) return token;
  return `${chars.slice(0, 4).join("")}${ELLIPSIS}${chars.slice(-4).join("")}`;
}

// A key, or an address with a key in it. A URL keeps its scheme and its path; the user part (a Sentry DSN's key) and a long first
// label of the host (a storage account ID) are shortened. Text with spaces in it is not a key and is returned as it is.
export function shortenId(value: string): string {
  const text = value.trim();
  if (!text || /\s/.test(text)) return value;
  const url = /^([a-z][a-z0-9+.-]*:\/\/)(?:([^@/?#]*)@)?([^/?#]*)(.*)$/i.exec(text);
  if (!url) return shortenToken(text);
  const [, scheme, user, host, rest] = url;
  const port = /:\d+$/.exec(host)?.[0] ?? "";
  const name = port ? host.slice(0, -port.length) : host;
  const [first, ...labels] = name.split(".");
  const shortHost = [shortenToken(first), ...labels].join(".") + port;
  const shortUser = user === undefined ? "" : `${user.split(":").map(shortenToken).join(":")}@`;
  return `${scheme}${shortUser}${shortHost}${rest}`;
}

// The settings whose value is an identifier that looks like a key (a price ID, a site key, a DSN, a storage address with an account
// ID in it). The rest (a bucket name, a region, an address to send mail from) is shown as it is.
const KEY_LIKE = [/^billing\.price_/, /^site\.turnstile_site_key$/, /^monitoring\.sentry_dsn$/, /^storage\.s3_endpoint$/];
export const isKeyLike = (settingKey: string) => KEY_LIKE.some((re) => re.test(settingKey));
