import { expect, test } from "@playwright/test";

// The demo clip sits on the landing page and on /features/inboxes: one video element with a still of
// its own, controls, no autoplay, and the same four lines beside it so the section reads without watching.
// The clip is not fetched on load (preload="none"), so opening the page requests neither video file.
const where = [
  { path: "/", name: "the landing page" },
  { path: "/features/inboxes", name: "the Inboxes feature page" },
];

for (const page of where) {
  test(`the demo clip is on ${page.name}, with its poster and no autoplay`, async ({ page: p }) => {
    await p.goto(page.path);
    const video = p.locator("video");
    await expect(video).toHaveCount(1);
    await expect(video).toBeVisible();
    // A still from the clip is the poster, so the box is filled before any video is fetched.
    await expect(video).toHaveAttribute("poster", "/demo/comments-inbox-poster.jpg");
    await expect(video).toHaveAttribute("controls", "");
    await expect(video).toHaveAttribute("preload", "none");
    await expect(video).toHaveAttribute("playsinline", "");
    expect(await video.evaluate((v) => (v as HTMLVideoElement).autoplay)).toBe(false);
    expect(await video.evaluate((v) => (v as HTMLVideoElement).muted)).toBe(true);
    await expect(video.locator('source[type="video/mp4"]')).toHaveAttribute("src", "/demo/comments-inbox.mp4");
    await expect(video.locator('source[type="video/webm"]')).toHaveAttribute("src", "/demo/comments-inbox.webm");
    // The caption names the product and the two surfaces, and the four lines say what happens.
    await expect(p.getByText("SocialReins, 35 seconds: Comments, then the Inbox. No sound.")).toBeVisible();
    const points = p.getByRole("list", { name: "What the clip shows" });
    await expect(points.getByRole("listitem")).toHaveCount(4);
    await expect(points).toContainText("read a DM conversation and reply");
    // Both files and the poster are served from public/demo.
    for (const [file, type] of [
      ["/demo/comments-inbox-poster.jpg", "image/jpeg"],
      ["/demo/comments-inbox.mp4", "video/mp4"],
      ["/demo/comments-inbox.webm", "video/webm"],
    ]) {
      const res = await p.request.get(file);
      expect(res.status(), file).toBe(200);
      expect(res.headers()["content-type"], file).toContain(type);
      expect((await res.body()).byteLength, file).toBeGreaterThan(1000);
    }
  });
}

test("the clip keeps a 16 by 9 box at 390 wide and still reads in dark mode", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/features/inboxes");
  const video = page.locator("video");
  await expect(video).toBeVisible();
  const box = (await video.boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(390);
  expect(Math.abs(box.width / box.height - 16 / 9)).toBeLessThan(0.03);
  // Nothing scrolls sideways on the page the clip is on.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test("reduced motion shows the poster and the controls, and fetches no video until play", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/features/inboxes");
  const video = page.locator("video");
  await expect(video).toHaveAttribute("preload", "none");
  await expect(video).toHaveAttribute("poster", "/demo/comments-inbox-poster.jpg");
  await expect(video).toHaveAttribute("controls", "");
  await expect(video.locator('source[type="video/mp4"]')).toHaveAttribute("src", "/demo/comments-inbox.mp4");
});

test("the video files are not fetched until the clip is played", async ({ page }) => {
  const clips: string[] = [];
  page.on("request", (r) => {
    if (/\/demo\/comments-inbox\.(webm|mp4)$/.test(new URL(r.url()).pathname)) clips.push(new URL(r.url()).pathname);
  });
  await page.goto("/");
  await page.locator("video").waitFor();
  await page.waitForTimeout(500);
  expect(clips).toEqual([]);
});
