// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button, NoteField, Sheet } from "./index.js";

afterEach(cleanup);

function Task({ onClose = () => undefined }: { onClose?: () => void }) {
  return (
    <Sheet
      modal
      title="Research"
      onClose={onClose}
      footnote="Counted in the app's own spend."
      actions={[
        <Button key="c">Cancel</Button>,
        <Button key="s" variant="primary">
          Start research
        </Button>,
      ]}
    >
      <NoteField label="Question" />
    </Sheet>
  );
}

function dialog(): HTMLElement {
  return screen.getByRole("dialog", { name: "Research" });
}

describe("a modal Sheet", () => {
  it("is a dialog over the page, in a scrim outside the caller's tree", () => {
    const { container } = render(<Task />);
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(dialog().getAttribute("aria-modal")).toBe("true");
    expect(dialog().parentElement?.className).toBe("gt-scrim");
    expect(dialog().parentElement?.parentElement).toBe(document.body);
  });

  it("moves focus into the panel when it opens", () => {
    render(<Task />);
    expect(document.activeElement).toBe(dialog());
  });

  it("closes on Escape, whatever has focus inside", () => {
    const onClose = vi.fn();
    render(<Task onClose={onClose} />);
    screen.getByRole("textbox", { name: "Question" }).focus();
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("calls the latest onClose, not the one it opened with", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(<Task onClose={first} />);
    rerender(<Task onClose={second} />);
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Escape" });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("keeps Tab inside: from the last control to the first", () => {
    render(<Task />);
    const close = screen.getByRole("button", { name: "Close" });
    const start = screen.getByRole("button", { name: "Start research" });
    start.focus();
    expect(fireEvent.keyDown(start, { key: "Tab" })).toBe(false);
    expect(document.activeElement).toBe(close);
  });

  it("keeps Shift+Tab inside: from the first control, and from the panel itself, to the last", () => {
    render(<Task />);
    const close = screen.getByRole("button", { name: "Close" });
    const start = screen.getByRole("button", { name: "Start research" });
    close.focus();
    expect(fireEvent.keyDown(close, { key: "Tab", shiftKey: true })).toBe(false);
    expect(document.activeElement).toBe(start);
    dialog().focus();
    expect(fireEvent.keyDown(dialog(), { key: "Tab", shiftKey: true })).toBe(false);
    expect(document.activeElement).toBe(start);
  });

  it("leaves Tab to the browser between controls inside", () => {
    render(<Task />);
    const field = screen.getByRole("textbox", { name: "Question" });
    field.focus();
    expect(fireEvent.keyDown(field, { key: "Tab" })).toBe(true);
  });

  it("pulls focus back in when it has left the panel", () => {
    render(
      <>
        <button>outside</button>
        <Task />
      </>,
    );
    const outside = screen.getByRole("button", { name: "outside" });
    outside.focus();
    expect(fireEvent.keyDown(outside, { key: "Tab" })).toBe(false);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" }));
  });

  it("stops the page behind scrolling while it is open, and gives it back", () => {
    document.body.style.overflow = "auto";
    const { unmount } = render(<Task />);
    expect(document.body.style.overflow).toBe("hidden");
    unmount();
    expect(document.body.style.overflow).toBe("auto");
    document.body.style.overflow = "";
  });

  it("returns focus to what had it before it opened", async () => {
    const user = userEvent.setup();
    function Opener() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>Open</button>
          <Sheet modal open={open} title="Research" onClose={() => setOpen(false)}>
            <p>body</p>
          </Sheet>
        </>
      );
    }
    render(<Opener />);
    const opener = screen.getByRole("button", { name: "Open" });
    await user.click(opener);
    expect(dialog()).toBeDefined();
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("closes on a press that starts and ends on the scrim, not on one that starts inside", () => {
    const onClose = vi.fn();
    render(<Task onClose={onClose} />);
    const scrim = dialog().parentElement as HTMLElement;
    fireEvent.mouseDown(dialog());
    fireEvent.mouseUp(scrim);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.mouseDown(scrim);
    fireEvent.mouseUp(scrim);
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(dialog());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes from its close button", () => {
    const onClose = vi.fn();
    render(<Task onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("draws nothing and listens to nothing while closed", () => {
    const onClose = vi.fn();
    render(
      <Sheet modal open={false} title="Research" onClose={onClose}>
        x
      </Sheet>,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
    expect(document.body.style.overflow).toBe("");
  });
});

describe("a Sheet in place", () => {
  it("traps nothing: Escape and Tab are the page's", () => {
    const onClose = vi.fn();
    const { container } = render(
      <Sheet title="Research" onClose={onClose}>
        <NoteField label="Question" />
      </Sheet>,
    );
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    expect(dialog().getAttribute("aria-modal")).toBeNull();
    expect(container.querySelector(".gt-scrim")).toBeNull();
    expect(fireEvent.keyDown(document.body, { key: "Escape" })).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
    expect(document.body.style.overflow).toBe("");
  });
});
