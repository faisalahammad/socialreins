// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FeaturedBadges } from "@/components/featured-badges";

const VALLEY = "https://found.joinvalley.co/badge/socialreins.svg?style=featured&theme=light";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const anchors = () => [...document.querySelectorAll<HTMLAnchorElement>("a.featured-badge")];
const imgsFor = (src: string) => [...document.querySelectorAll<HTMLImageElement>("a.featured-badge img")].filter((i) => i.getAttribute("src") === src);

describe("FeaturedBadges", () => {
  it("keeps every directory badge hotlinked as the directory gave it, in the carousel and its copy", () => {
    render(<FeaturedBadges />);
    const valley = imgsFor(VALLEY);
    expect(valley).toHaveLength(2); // the track holds two groups, for a seamless loop
    expect(valley[0].closest("a")?.getAttribute("href")).toBe("https://found.joinvalley.co/p/socialreins");
    expect(valley[0].getAttribute("alt")).toBe("Featured on Found by Valley");
    expect(anchors().every((a) => a.style.display !== "none")).toBe(true);
  });

  it("lists Open Source Alternatives with its badge as given and a link that is never followed", () => {
    render(<FeaturedBadges />);
    const imgs = imgsFor("https://www.opensourcealternatives.to/badge-osa.svg");
    expect(imgs).toHaveLength(2);
    const link = imgs[0].closest("a");
    expect(link?.getAttribute("href")).toBe("https://www.opensourcealternatives.to");
    expect(link?.getAttribute("rel")).toBe("nofollow noopener");
    expect(imgs[0].getAttribute("alt")).toBe("As seen on Open Source Alternatives");
  });

  it("shows Hype Star with its own markup, never followed", () => {
    render(<FeaturedBadges />);
    const [link, copy] = document.querySelectorAll("a.hypestar-badge");
    expect(link.getAttribute("rel")).toBe("noopener nofollow");
    expect(link.getAttribute("href")).toBe("https://hypestar.org/?utm_source=supporter_badge&utm_medium=referral&utm_campaign=hype_star_badge");
    expect(link.querySelector("img.hypestar-badge__image")?.getAttribute("width")).toBe("140");
    expect(link.querySelector("img")?.getAttribute("height")).toBe("24");
    expect(copy.getAttribute("tabindex")).toBe("-1");
  });

  it("hides a badge whose image fails to load, so no broken-image icon with its alt text shows", () => {
    render(<FeaturedBadges />);
    const before = anchors().length;
    const [first, second] = imgsFor(VALLEY);
    fireEvent.error(first);
    expect(first.closest("a")?.style.display).toBe("none");
    // Only that badge goes: the other ones, and the copy of it, are still shown until their own image fails.
    expect(second.closest("a")?.style.display).not.toBe("none");
    expect(anchors().filter((a) => a.style.display === "none")).toHaveLength(1);
    expect(anchors()).toHaveLength(before);
    expect(screen.getAllByRole("link", { hidden: true }).length).toBe(before + 2); // plus Hype Star and its copy
  });

  it("hides a badge whose image had already failed before the page was hydrated", () => {
    vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(true);
    vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(0);
    render(<FeaturedBadges />);
    expect(anchors().length).toBeGreaterThan(0);
    expect(anchors().every((a) => a.style.display === "none")).toBe(true);
  });

  it("shows a badge whose image is loaded", () => {
    vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(true);
    vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(220);
    render(<FeaturedBadges />);
    expect(anchors().every((a) => a.style.display !== "none")).toBe(true);
  });
});
