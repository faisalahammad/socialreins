// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { PostCard } from "@/components/post-card";
import type { Connection } from "@/lib/connections";
import type { Item } from "@/lib/inbox";

afterEach(cleanup);

it("shows one @ before the account's handle, stored with it (Telegram, Mastodon) or without", () => {
  const post = { id: null, number: null, text: "News", media_url: null, url: null, posted_at: null };
  for (const [platform, handle, shown] of [
    ["telegram", "@acme_news", "@acme_news"],
    ["mastodon", "@us@mastodon.social", "@us@mastodon.social"],
    ["bluesky", "acme.bsky.social", "@acme.bsky.social"],
  ] as const) {
    const item = { platform, kind: "comment", post } as unknown as Item;
    const account = { provider: platform, handle, display_name: "Acme", avatar_url: null } as unknown as Connection;
    const { unmount } = render(<PostCard item={item} account={account} />);
    expect(screen.getByText(shown, { exact: true })).toBeTruthy();
    unmount();
  }
});
