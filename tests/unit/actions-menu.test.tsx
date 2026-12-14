// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ActionsMenu } from "@/components/actions-menu";

afterEach(cleanup);

function setup(over: { busy?: boolean; disabled?: boolean } = {}) {
  const approve = vi.fn();
  const remove = vi.fn();
  render(
    <div>
      <button type="button">before</button>
      <ActionsMenu
        id="row-1"
        label="Actions for ha***@gm***.com"
        actions={[
          { label: "Approve", onSelect: approve, disabled: over.disabled },
          { label: "Remove", onSelect: remove },
        ]}
      />
      <button type="button">after</button>
    </div>,
  );
  const trigger = screen.getByRole("button", { name: "Actions for ha***@gm***.com" });
  return { approve, remove, trigger };
}

describe("ActionsMenu", () => {
  it("is a button that opens a menu, and says so to a screen reader", () => {
    const { trigger } = setup();
    expect(trigger.getAttribute("aria-haspopup")).toBe("menu");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.textContent).toBe("Actions");
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    const menu = screen.getByRole("menu", { name: "Actions for ha***@gm***.com" });
    expect(trigger.getAttribute("aria-controls")).toBe(menu.id);
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Approve", "Remove"]);
  });

  it("puts the focus on the first item when it opens, and on the last when ArrowUp opens it", () => {
    const { trigger } = setup();
    fireEvent.click(trigger);
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Approve" }));
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    fireEvent.keyDown(trigger, { key: "ArrowUp" });
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Remove" }));
  });

  it("opens with ArrowDown on the button", () => {
    const { trigger } = setup();
    trigger.focus();
    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    expect(screen.getByRole("menu")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Approve" }));
  });

  it("moves between items with the arrows, Home and End, around the ends", () => {
    const { trigger } = setup();
    fireEvent.click(trigger);
    const [approve, remove] = screen.getAllByRole("menuitem");
    fireEvent.keyDown(approve, { key: "ArrowDown" });
    expect(document.activeElement).toBe(remove);
    fireEvent.keyDown(remove, { key: "ArrowDown" });
    expect(document.activeElement).toBe(approve);
    fireEvent.keyDown(approve, { key: "ArrowUp" });
    expect(document.activeElement).toBe(remove);
    fireEvent.keyDown(remove, { key: "Home" });
    expect(document.activeElement).toBe(approve);
    fireEvent.keyDown(approve, { key: "End" });
    expect(document.activeElement).toBe(remove);
  });

  it("closes on Escape and gives the focus back to the button", () => {
    const { trigger } = setup();
    fireEvent.click(trigger);
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);
  });

  it("closes on a click outside, and on a second click on the button", () => {
    const { trigger } = setup();
    fireEvent.click(trigger);
    fireEvent.mouseDown(screen.getByRole("button", { name: "after" }));
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.click(trigger);
    expect(screen.getByRole("menu")).toBeTruthy();
    fireEvent.mouseDown(trigger);
    fireEvent.click(trigger);
    expect(screen.queryByRole("menu")).toBeNull();
    // A click inside the menu does not close it by itself.
    fireEvent.click(trigger);
    fireEvent.mouseDown(screen.getByRole("menuitem", { name: "Remove" }));
    expect(screen.getByRole("menu")).toBeTruthy();
  });

  it("closes when the focus moves on with Tab", () => {
    const { trigger } = setup();
    fireEvent.click(trigger);
    fireEvent.keyDown(document.activeElement!, { key: "Tab" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("runs the item that is chosen, closes, and puts the focus back on the button", () => {
    const { approve, remove, trigger } = setup();
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("menuitem", { name: "Remove" }));
    expect(remove).toHaveBeenCalledTimes(1);
    expect(approve).not.toHaveBeenCalled();
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("does not run an item that is disabled, and keeps the menu open", () => {
    const { approve, trigger } = setup({ disabled: true });
    fireEvent.click(trigger);
    const item = screen.getByRole("menuitem", { name: "Approve" });
    expect(item.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(item);
    expect(approve).not.toHaveBeenCalled();
    expect(screen.getByRole("menu")).toBeTruthy();
  });

  it("follows its button when the page scrolls or resizes, instead of floating away or closing", () => {
    const { trigger } = setup();
    let bottom = 100;
    trigger.getBoundingClientRect = () => ({ top: bottom - 30, bottom, left: 500, right: 600, width: 100, height: 30, x: 500, y: bottom - 30, toJSON: () => ({}) });
    fireEvent.click(trigger);
    const menu = screen.getByRole("menu");
    expect(menu.style.top).toBe("104px");
    bottom = 60;
    fireEvent.scroll(window);
    expect(screen.getByRole("menu")).toBe(menu);
    expect(menu.style.top).toBe("64px");
    bottom = 200;
    fireEvent(window, new Event("resize"));
    expect(menu.style.top).toBe("204px");
  });
});
