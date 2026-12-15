// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { KeyLikeField, SecretField } from "@/components/secret-field";

afterEach(cleanup);

const MASK = "••••••••ab12";

function Secret({ masked, onChange }: { masked: string | null; onChange?: (v: string | null) => void }) {
  const [value, setValue] = useState<string | null>(null);
  return (
    <>
      <label htmlFor="s">Stripe secret key</label>
      <SecretField
        id="s"
        label="Stripe secret key"
        masked={masked}
        value={value}
        onChange={(v) => {
          setValue(v);
          onChange?.(v);
        }}
      />
    </>
  );
}

describe("a secret box", () => {
  it("shows the mask in a read-only box, with no way to see the secret", () => {
    render(<Secret masked={MASK} />);
    const box = screen.getByLabelText("Stripe secret key") as HTMLInputElement;
    expect(box.value).toBe(MASK);
    expect(box.readOnly).toBe(true);
    expect(box.type).toBe("text");
    // Nothing that shows, copies or reveals.
    expect(screen.queryByRole("button", { name: /show|reveal|copy|eye/i })).toBeNull();
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Replace"]);
  });

  it("opens an empty box on Replace, and Cancel goes back to the mask and keeps what was saved", () => {
    const changes = vi.fn();
    render(<Secret masked={MASK} onChange={changes} />);
    fireEvent.click(screen.getByRole("button", { name: "Replace Stripe secret key" }));
    const box = screen.getByLabelText("Stripe secret key") as HTMLInputElement;
    expect(box.type).toBe("password");
    expect(box.value).toBe("");
    expect(box.readOnly).toBe(false);
    expect(document.activeElement).toBe(box);
    fireEvent.change(box, { target: { value: "sk_live_new" } });
    expect(changes).toHaveBeenLastCalledWith("sk_live_new");
    fireEvent.click(screen.getByRole("button", { name: "Keep the saved Stripe secret key" }));
    expect(changes).toHaveBeenLastCalledWith(null);
    expect((screen.getByLabelText("Stripe secret key") as HTMLInputElement).value).toBe(MASK);
  });

  it("is an open password box when nothing is saved, with nothing to cancel", () => {
    render(<Secret masked={null} />);
    const box = screen.getByLabelText("Stripe secret key") as HTMLInputElement;
    expect(box.type).toBe("password");
    expect(box.value).toBe("");
    expect(screen.queryByRole("button")).toBeNull();
  });
});

function Id({ saved, initial = saved }: { saved: string; initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <label htmlFor="i">Sentry DSN</label>
      <KeyLikeField id="i" label="Sentry DSN" saved={saved} value={value} onChange={setValue} />
    </>
  );
}

const DSN = "https://0123456789abcdef0123456789abcdef@o1.ingest.sentry.io/2";

describe("an identifier that looks like a key", () => {
  it("is shortened and read-only until its eye is pressed, and the eye hides it again", () => {
    render(<Id saved={DSN} />);
    const box = screen.getByLabelText("Sentry DSN") as HTMLInputElement;
    expect(box.value).toBe("https://0123…cdef@o1.ingest.sentry.io/2");
    expect(box.readOnly).toBe(true);
    expect(document.body.innerHTML).not.toContain("456789abcdef0123");
    const eye = screen.getByRole("button", { name: "Show Sentry DSN" });
    expect(eye.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(eye);
    expect(box.value).toBe(DSN);
    expect(box.readOnly).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Hide Sentry DSN" }));
    expect(box.value).toBe("https://0123…cdef@o1.ingest.sentry.io/2");
    expect(box.readOnly).toBe(true);
  });

  it("is an ordinary box when empty or short, with no eye", () => {
    const { unmount } = render(<Id saved="" />);
    expect((screen.getByLabelText("Sentry DSN") as HTMLInputElement).readOnly).toBe(false);
    expect(screen.queryByRole("button")).toBeNull();
    unmount();
    render(<Id saved="https://abc123@o1.ingest.sentry.io/2" />);
    expect((screen.getByLabelText("Sentry DSN") as HTMLInputElement).value).toBe("https://abc123@o1.ingest.sentry.io/2");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("starts shortened again when a new value is saved", () => {
    const { rerender } = render(<KeyLikeField id="i" label="Sentry DSN" saved={DSN} value={DSN} onChange={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Show Sentry DSN" }));
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe(DSN);
    const next = DSN.replace("0123456789abcdef", "fedcba9876543210");
    rerender(<KeyLikeField id="i" label="Sentry DSN" saved={next} value={next} onChange={() => {}} />);
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("https://fedc…cdef@o1.ingest.sentry.io/2");
  });
});
