// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReplyImageButton, ReplyImages, useReplyPictures } from "@/components/reply-images";
import { picturesBlock } from "@/lib/reply-images";

const upload = vi.hoisted(() => vi.fn());
vi.mock("@/lib/uploads", async (original) => ({ ...(await original<typeof import("@/lib/uploads")>()), uploadFile: upload }));

let made = 0;
beforeEach(() => {
  made = 0;
  upload.mockReset();
  upload.mockImplementation(async () => ({ id: "u", url: `https://brain.test/media/${++made}.png`, content_type: "image/png", size: 1 }));
  URL.createObjectURL = vi.fn(() => `blob:${++made}`);
  URL.revokeObjectURL = vi.fn();
});
afterEach(cleanup);

function Harness({ platform = "bluesky", dm = false }: { platform?: string; dm?: boolean }) {
  const pictures = useReplyPictures();
  return (
    <>
      <button type="button" onClick={() => pictures.restore(pictures.pictures, true)}>
        mark stale
      </button>
      <p id="reply-count">count</p>
      <ReplyImageButton pictures={pictures} platform={platform} dm={dm} describedBy="reply-count" />
      <ReplyImages pictures={pictures} platform={platform} dm={dm} />
      <output data-testid="block">{picturesBlock(pictures.pictures) ?? "ok"}</output>
      <output data-testid="links">{pictures.pictures.map((p) => `${p.state}:${p.url ?? ""}:${p.alt}`).join("|")}</output>
    </>
  );
}

const png = (name: string) => new File(["x"], name, { type: "image/png" });
const pick = (...files: File[]) => fireEvent.change(document.getElementById("reply-images-input")!, { target: { files } });

describe("ReplyImages", () => {
  it("shows no control on a network that sends a reply as text only, nor on a Bluesky DM or an Instagram comment", () => {
    for (const [platform, dm] of [["x", false], ["threads", false], ["instagram", false], ["youtube", false], ["linkedin", false], ["bluesky", true]] as const) {
      const { container, unmount } = render(<Harness platform={platform} dm={dm} />);
      expect(screen.queryByRole("button", { name: "Add image" })).toBeNull();
      expect(container.querySelector("input[type=file]")).toBeNull();
      unmount();
    }
  });

  it("states Bluesky's limits next to the button, which a screen reader gets as its description", () => {
    render(<Harness />);
    const add = screen.getByRole("button", { name: "Add image" });
    expect(add.getAttribute("aria-describedby")).toContain("reply-images-hint");
    expect(document.getElementById("reply-images-hint")!.textContent).toMatch(/Up to 4 images.*1 MB.*300 characters/);
  });

  it("uploads each picked image, with a labelled alt text field and a Remove button", async () => {
    render(<Harness />);
    pick(png("cat.png"), png("dog.png"));
    expect(screen.getByTestId("block").textContent).toMatch(/still uploading/);
    await waitFor(() => expect(screen.getByTestId("block").textContent).toBe("ok"));
    const alt = screen.getByLabelText("Alt text for image 1");
    fireEvent.change(alt, { target: { value: "A cat on a sofa" } });
    expect(screen.getByLabelText("Alt text for image 2")).toBeTruthy();
    expect(screen.getByTestId("links").textContent).toContain(":A cat on a sofa");
    expect(screen.getByRole("button", { name: "Remove image 1, cat.png" })).toBeTruthy();
    expect(upload).toHaveBeenCalledTimes(2);
    // Enter in it would send the reply: the browser's own submit is stopped (false), other keys are left alone.
    expect(fireEvent.keyDown(alt, { key: "Enter" })).toBe(false);
    expect(fireEvent.keyDown(alt, { key: "a" })).toBe(true);
  });

  it("stops at four, says so, and names a file left out", async () => {
    render(<Harness />);
    pick(png("1.png"), png("2.png"), png("3.png"), png("4.png"), png("5.png"));
    await waitFor(() => expect(screen.getByTestId("block").textContent).toBe("ok"));
    expect(screen.getAllByRole("listitem").filter((li) => li.querySelector("img"))).toHaveLength(4);
    expect(screen.getByRole("alert").textContent).toContain("5.png was left out");
    expect((screen.getByRole("button", { name: "Add image" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("4 of 4 images added.")).toBeTruthy();
  });

  it("keeps a picture whose upload failed, says why, holds the reply back and can try again", async () => {
    upload.mockResolvedValueOnce("media_type_not_supported");
    render(<Harness />);
    pick(png("cat.png"));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Not uploaded: it is not a JPEG, PNG, WebP, GIF");
    expect(screen.getByTestId("block").textContent).toMatch(/did not upload/);
    // The thumbnail and its alt field are still there: nothing was dropped.
    expect(screen.getByLabelText("Alt text for image 1")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByTestId("block").textContent).toBe("ok"));
    expect(upload).toHaveBeenCalledTimes(2);
  });

  it("removes a picture, tells a screen reader, and returns the focus to Add image", async () => {
    render(<Harness />);
    pick(png("cat.png"));
    await waitFor(() => expect(screen.getByTestId("block").textContent).toBe("ok"));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Remove image 1, cat.png" })));
    expect(screen.queryByLabelText("Alt text for image 1")).toBeNull();
    expect(screen.getByText("Image 1 removed.")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Add image" }));
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });

  it("refuses a file that is no image Bluesky takes without uploading it", () => {
    render(<Harness />);
    pick(new File(["x"], "clip.mp4", { type: "video/mp4" }));
    expect(screen.getByRole("alert").textContent).toContain("clip.mp4 was left out");
    expect(upload).not.toHaveBeenCalled();
  });

  it("moves the focus to an image that stays when one goes from a full list, not to a disabled button", async () => {
    render(<Harness />);
    pick(png("1.png"), png("2.png"), png("3.png"), png("4.png"));
    await waitFor(() => expect(screen.getByTestId("block").textContent).toBe("ok"));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Remove image 2, 2.png" })));
    expect(document.activeElement).toBe(screen.getByLabelText("Alt text for image 2"));
    // The last one goes: the one before it takes the focus.
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Remove image 3, 4.png" })));
    expect(document.activeElement).toBe(screen.getByLabelText("Alt text for image 2"));
  });

  it("marks every picture to upload again from its file when brain no longer holds them, and holds the reply back", async () => {
    render(<Harness />);
    pick(png("cat.png"));
    await waitFor(() => expect(screen.getByTestId("block").textContent).toBe("ok"));
    fireEvent.click(screen.getByRole("button", { name: "mark stale" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Not stored any more");
    expect(screen.getByTestId("block").textContent).toMatch(/did not upload/);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByTestId("block").textContent).toBe("ok"));
    expect(upload).toHaveBeenCalledTimes(2);
  });

  it("revokes the previews of what it still holds when it goes away", async () => {
    const { unmount } = render(<Harness />);
    pick(png("cat.png"));
    await waitFor(() => expect(screen.getByTestId("block").textContent).toBe("ok"));
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });
});

describe("ReplyImages on Meta", () => {
  it("states Meta's limits, not Bluesky's, on a Facebook or Instagram DM", () => {
    for (const platform of ["facebook", "instagram"]) {
      const { unmount } = render(<Harness platform={platform} dm />);
      const hint = document.getElementById("reply-images-hint")!.textContent!;
      expect(hint).toMatch(/Up to 4 images, JPEG, PNG or GIF, 8 MB each/);
      expect(hint).not.toMatch(/Bluesky|1 MB|300/);
      unmount();
    }
  });

  it("takes four on a DM with no alt text fields, and uploads them", async () => {
    render(<Harness platform="facebook" dm />);
    pick(png("1.png"), png("2.png"), png("3.png"), png("4.png"), png("5.png"));
    await waitFor(() => expect(screen.getByTestId("block").textContent).toBe("ok"));
    expect(screen.getAllByRole("listitem").filter((li) => li.querySelector("img"))).toHaveLength(4);
    expect(screen.queryByLabelText("Alt text for image 1")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("5.png was left out: a reply takes up to 4 images.");
    expect(screen.getByText("4 of 4 images added.")).toBeTruthy();
  });

  it("takes one on a Facebook comment reply and then closes the button", async () => {
    render(<Harness platform="facebook" dm={false} />);
    pick(png("1.png"), png("2.png"));
    await waitFor(() => expect(screen.getByTestId("block").textContent).toBe("ok"));
    expect(screen.getAllByRole("listitem").filter((li) => li.querySelector("img"))).toHaveLength(1);
    expect(screen.getByRole("alert").textContent).toContain("2.png was left out: a reply takes one image.");
    expect((screen.getByRole("button", { name: "Add image" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("1 of 1 image added.")).toBeTruthy();
  });

  it("refuses WebP and a file over 8 MB without uploading them", () => {
    render(<Harness platform="instagram" dm />);
    pick(new File(["x"], "a.webp", { type: "image/webp" }));
    expect(screen.getByRole("alert").textContent).toContain("a.webp was left out: Instagram takes JPEG, PNG or GIF images.");
    const big = new File(["x"], "big.png", { type: "image/png" });
    Object.defineProperty(big, "size", { value: 8_000_001 });
    pick(big);
    expect(screen.getByRole("alert").textContent).toContain("big.png was left out: Instagram takes images up to 8 MB.");
    expect(upload).not.toHaveBeenCalled();
  });

  it("moves the focus to the Remove button of the picture that stays, as there is no alt text field", async () => {
    render(<Harness platform="facebook" dm />);
    pick(png("1.png"), png("2.png"));
    await waitFor(() => expect(screen.getByTestId("block").textContent).toBe("ok"));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Remove image 1, 1.png" })));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Remove image 1, 2.png" }));
  });
});
