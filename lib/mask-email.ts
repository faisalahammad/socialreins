// Masks an email for a screen that may be recorded: `harun@gmail.com` becomes `ha***@gm***.com`.
//
// The shape is fixed: the stars are always three, whatever the real length, so the mask does not say how long the name is.
// What shows is the start of the name and of the host, the less of it the shorter it is, and the TLD (the last label). A plus tag
// (`harun+news@...`) never shows and never counts. Anything that is not an address with something on both sides of an `@` is
// `***`. It cuts whole characters, not halves of an emoji or of a letter with its accent.

const STARS = "***";

// The characters a person sees, so an emoji or a letter with a combining accent is cut whole.
const parts = (text: string): string[] =>
  typeof Intl !== "undefined" && "Segmenter" in Intl
    ? Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text), (s) => s.segment)
    : Array.from(text);

// How much of a text of `n` characters may show. The aim is that the start never gives the rest away: a short name shows less.
const shown = (n: number, longest: number) => (n >= longest ? 2 : n >= longest - 2 ? 1 : 0);

export function maskEmail(email: string): string {
  const text = email.trim();
  const at = text.lastIndexOf("@");
  if (at < 0) return STARS;
  const local = text.slice(0, at);
  const domain = text.slice(at + 1);
  if (!local || !domain) return STARS;

  // A tag after the first plus is left out: it is not the name, and it must not change how much shows.
  const name = parts(local.split("+")[0]);
  const dot = domain.lastIndexOf(".");
  const hasTld = dot > 0 && dot < domain.length - 1;
  const host = parts(hasTld ? domain.slice(0, dot) : domain);
  const tld = hasTld ? domain.slice(dot + 1) : "";

  return `${name.slice(0, shown(name.length, 5)).join("")}${STARS}@${host.slice(0, shown(host.length, 4)).join("")}${STARS}${tld ? `.${tld}` : ""}`;
}

// An address inside free text, such as a Name a person typed or a reporter's contact line. It has something on both sides of an
// `@` and a domain that ends in a dot and at least two letters, so `ann@example.com` counts and `@handle` or `5 @ 3pm` does not. A
// sentence's own full stop after it is left out of the match.
const IN_TEXT = /[^\s@<>()[\]",;:]+@[^\s@<>()[\]",;:]+\.\p{L}{2,}/gu;

export function hasEmail(text: string | null | undefined): boolean {
  return !!text && new RegExp(IN_TEXT.source, IN_TEXT.flags).test(text);
}

// The text with every address in it masked the way `maskEmail` does, and the rest of it as it was.
export function maskEmailsIn(text: string): string {
  return text.replace(IN_TEXT, (address) => maskEmail(address));
}
