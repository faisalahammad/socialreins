// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BestTimeSuggestions } from "@/components/best-times";
import * as analytics from "@/lib/analytics";

vi.mock("@/lib/analytics", async (orig) => ({ ...(await orig<typeof analytics>()), getBestTimes: vi.fn() }));
const getBestTimes = vi.mocked(analytics.getBestTimes);

const answer = (extra: Partial<analytics.BestTimes> = {}): analytics.BestTimes => ({
  platform: "bluesky",
  tz: "UTC",
  posts: 34,
  from: "2026-09-03",
  to: "2026-11-05",
  min_posts: 20,
  suggestions: [{ weekday: 3, hour: 12, posts: 4, median: 12.5 }],
  reason: null,
  ...extra,
});
const flush = () => act(async () => {});
const props = { setId: "s1", zone: "UTC", platforms: ["bluesky" as const], open: true, at: "", onPick: () => {} };

// A phone: the schedule row opens on a tap (`open`). jsdom 31.2 answers matchMedia for a 1024 wide window, which would make
// every width query true and the row always open; older jsdom had no matchMedia at all, which the component treats as narrow.
const narrow = () => ({ matches: false, media: "", addEventListener: () => {}, removeEventListener: () => {} }) as unknown as MediaQueryList;
beforeEach(() => {
  getBestTimes.mockReset();
  vi.stubGlobal("matchMedia", narrow);
  window.matchMedia = narrow;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("BestTimeSuggestions", () => {
  it("shows the dates brain gave as they are in a zone far ahead of UTC", async () => {
    getBestTimes.mockResolvedValue(answer());
    for (const zone of ["Pacific/Auckland", "Pacific/Kiritimati", "Pacific/Pago_Pago"]) {
      render(<BestTimeSuggestions {...props} zone={zone} />);
      await flush();
      expect(screen.getByText(/Sep 3, 2026 to Nov 5, 2026/)).toBeTruthy();
      cleanup();
    }
  });

  it("says what it rests on, with each slot's posts and median in the text, and does not call it the best", async () => {
    getBestTimes.mockResolvedValue(answer());
    render(<BestTimeSuggestions {...props} />);
    await flush();
    expect(screen.getByRole("button", { name: "Wednesday 12 PM, 4 posts, median 12.5" })).toBeTruthy();
    expect(screen.getByText(/Based on 34 of your posts/)).toBeTruthy();
    expect(screen.getByText(/Past results, not a promise/)).toBeTruthy();
    expect(screen.queryByText(/best/i)).toBeNull();
  });

  it("shows a loading line, not the no-numbers line, while it reads", async () => {
    let done!: (v: analytics.BestTimes) => void;
    getBestTimes.mockReturnValue(new Promise((r) => (done = r)));
    render(<BestTimeSuggestions {...props} platforms={["bluesky", "linkedin"]} />);
    await flush();
    expect(screen.getByText("Reading your past posts...")).toBeTruthy();
    expect(screen.queryByText(/No suggestion for LinkedIn/)).toBeNull();
    await act(async () => done(answer()));
    expect(screen.queryByText("Reading your past posts...")).toBeNull();
    expect(screen.getByText(/No suggestion for LinkedIn/)).toBeTruthy();
  });

  it("reads the one account picked, and the whole set again when the pick widens", async () => {
    getBestTimes.mockResolvedValue(answer());
    const { rerender } = render(<BestTimeSuggestions {...props} accountFor={() => "a1"} />);
    await flush();
    expect(getBestTimes).toHaveBeenLastCalledWith("bluesky", "UTC", "s1", "a1");
    rerender(<BestTimeSuggestions {...props} accountFor={() => undefined} />);
    await flush();
    expect(getBestTimes).toHaveBeenLastCalledWith("bluesky", "UTC", "s1", undefined);
  });

  it("reads nothing while the schedule row is hidden, then reads when it opens", async () => {
    getBestTimes.mockResolvedValue(answer());
    const { rerender, container } = render(<BestTimeSuggestions {...props} open={false} />);
    await flush();
    expect(getBestTimes).not.toHaveBeenCalled();
    expect(container.textContent).toBe("");
    rerender(<BestTimeSuggestions {...props} open />);
    await flush();
    expect(getBestTimes).toHaveBeenCalledTimes(1);
  });

  it("asks again for another set, and an older answer that arrives late never shows", async () => {
    let first!: (v: analytics.BestTimes) => void;
    getBestTimes.mockReturnValueOnce(new Promise((r) => (first = r)));
    getBestTimes.mockResolvedValueOnce(answer({ posts: 22, suggestions: [{ weekday: 5, hour: 9, posts: 3, median: 7 }] }));
    const { rerender } = render(<BestTimeSuggestions {...props} setId="s1" />);
    await flush();
    rerender(<BestTimeSuggestions {...props} setId="s2" />);
    await flush();
    expect(getBestTimes).toHaveBeenLastCalledWith("bluesky", "UTC", "s2", undefined);
    expect(screen.getByText(/Based on 22 of your posts/)).toBeTruthy();
    await act(async () => first(answer({ posts: 99 })));
    expect(screen.queryByText(/99 of your posts/)).toBeNull();
    expect(screen.getByText(/Based on 22 of your posts/)).toBeTruthy();
  });

  it("works the time out at the click, keeping 5 minutes of lead from then", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    // Wed 2 Dec 2026 11:50 UTC: 12:00 is 10 minutes away when it renders, 3 when it is clicked.
    vi.setSystemTime(Date.UTC(2026, 11, 2, 11, 50));
    getBestTimes.mockResolvedValue(answer());
    const onPick = vi.fn();
    render(<BestTimeSuggestions {...props} onPick={onPick} />);
    await flush();
    vi.setSystemTime(Date.UTC(2026, 11, 2, 11, 57));
    fireEvent.click(screen.getByRole("button", { name: /Wednesday 12 PM/ }));
    expect(onPick).toHaveBeenCalledWith("2026-12-09T12:00:00.000Z", "12:00");
  });

  it("shows the chip pressed and says what was set, only while the picker still holds that time", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.UTC(2026, 11, 2, 9, 0));
    getBestTimes.mockResolvedValue(answer());
    let at = "";
    const onPick = vi.fn((iso: string) => (at = iso));
    const { rerender } = render(<BestTimeSuggestions {...props} onPick={onPick} at={at} />);
    await flush();
    const chip = () => screen.getByRole("button", { name: /Wednesday 12 PM/ });
    expect(chip().getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(chip());
    rerender(<BestTimeSuggestions {...props} onPick={onPick} at={at} />);
    expect(chip().getAttribute("aria-pressed")).toBe("true");
    // Only the note is live, never the list.
    expect(screen.getByRole("group", { name: "Best times to post" }).hasAttribute("aria-live")).toBe(false);
    const note = screen.getByText(/Publish at set to Wednesday, Dec 2, 12:00 PM\./);
    expect(note.getAttribute("aria-live")).toBe("polite");
    // The person types another time: the chip lets go and the message goes.
    rerender(<BestTimeSuggestions {...props} onPick={onPick} at="2026-12-03T10:00:00.000Z" />);
    expect(chip().getAttribute("aria-pressed")).toBe("false");
    expect(screen.queryByText(/Publish at set to/)).toBeNull();
  });

  it("says when the hour does not exist that day", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.UTC(2027, 2, 25, 12));
    getBestTimes.mockResolvedValue(answer({ suggestions: [{ weekday: 7, hour: 2, posts: 3, median: 9 }] }));
    let at = "";
    const onPick = vi.fn((iso: string) => (at = iso));
    const zone = "Europe/Berlin";
    const { rerender } = render(<BestTimeSuggestions {...props} zone={zone} onPick={onPick} at={at} />);
    await flush();
    fireEvent.click(screen.getByRole("button", { name: /Sunday 2 AM/ }));
    rerender(<BestTimeSuggestions {...props} zone={zone} onPick={onPick} at={at} />);
    expect(screen.getByText(/02:00 does not exist that day, so it is 03:00/)).toBeTruthy();
  });

  it("lets go of a pick when the set or the zone changes, and never calls a skipped hour for another zone", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.UTC(2027, 2, 25, 12));
    getBestTimes.mockResolvedValue(answer({ suggestions: [{ weekday: 7, hour: 3, posts: 3, median: 9 }] }));
    let at = "";
    const onPick = vi.fn((iso: string) => (at = iso));
    const { rerender } = render(<BestTimeSuggestions {...props} zone="Europe/Berlin" onPick={onPick} at={at} />);
    await flush();
    fireEvent.click(screen.getByRole("button", { name: /Sunday 3 AM/ }));
    rerender(<BestTimeSuggestions {...props} zone="Europe/Berlin" onPick={onPick} at={at} />);
    expect(screen.getByRole("button", { name: /Sunday 3 AM/ }).getAttribute("aria-pressed")).toBe("true");
    // Another set (same time still in the picker): the chip is not pressed and nothing is claimed.
    rerender(<BestTimeSuggestions {...props} setId="s2" zone="Europe/Berlin" onPick={onPick} at={at} />);
    await flush();
    expect(screen.getByRole("button", { name: /Sunday 3 AM/ }).getAttribute("aria-pressed")).toBe("false");
    expect(screen.queryByText(/Publish at set to/)).toBeNull();
    // Back, then another zone: same.
    rerender(<BestTimeSuggestions {...props} setId="s1" zone="Europe/Berlin" onPick={onPick} at={at} />);
    await flush();
    fireEvent.click(screen.getByRole("button", { name: /Sunday 3 AM/ }));
    rerender(<BestTimeSuggestions {...props} setId="s1" zone="Europe/Berlin" onPick={onPick} at={at} />);
    rerender(<BestTimeSuggestions {...props} setId="s1" zone="Pacific/Auckland" onPick={onPick} at={at} />);
    await flush();
    expect(screen.getByRole("button", { name: /Sunday 3 AM/ }).getAttribute("aria-pressed")).toBe("false");
    expect(screen.queryByText(/does not exist that day/)).toBeNull();
  });

  it("says when the hour happens twice and the first is picked", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.UTC(2027, 9, 28, 12));
    getBestTimes.mockResolvedValue(answer({ suggestions: [{ weekday: 7, hour: 2, posts: 3, median: 9 }] }));
    let at = "";
    const onPick = vi.fn((iso: string) => (at = iso));
    const { rerender } = render(<BestTimeSuggestions {...props} zone="Europe/Berlin" onPick={onPick} at={at} />);
    await flush();
    fireEvent.click(screen.getByRole("button", { name: /Sunday 2 AM/ }));
    rerender(<BestTimeSuggestions {...props} zone="Europe/Berlin" onPick={onPick} at={at} />);
    expect(onPick).toHaveBeenCalledWith("2027-10-31T00:00:00.000Z", "02:00");
    expect(screen.getByText(/02:00 happens twice that day \(the clocks go back\): the first one is picked\./)).toBeTruthy();
    expect(screen.getAllByText(/happens twice/).length).toBe(2);
  });
});
