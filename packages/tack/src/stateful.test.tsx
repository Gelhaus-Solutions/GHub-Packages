// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AnswerOptions, FoldedRow, RingMeter } from "./index.js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const OPTIONS = [
  { title: "Still true.", cost: "Verifies it." },
  { title: "Retire it.", cost: "Kept on record." },
];

function radio(name: string | RegExp): HTMLElement {
  return screen.getByRole("radio", { name });
}

describe("AnswerOptions", () => {
  it("has nothing chosen at first, and the first answer as the one tab stop", () => {
    render(<AnswerOptions options={OPTIONS} aria-label="Is it still true?" />);
    expect(screen.getByRole("radiogroup", { name: "Is it still true?" })).toBeDefined();
    expect(screen.getAllByRole("radio").map((node) => node.getAttribute("aria-checked"))).toEqual([
      "false",
      "false",
      "false",
    ]);
    expect(radio(/Still true/).tabIndex).toBe(0);
    expect(radio(/Retire it/).tabIndex).toBe(-1);
    expect(screen.getByRole("button", { name: "Answer" })).toBeDefined();
  });

  it("chooses on click, reads Answer with the number, and passes the tab stop on", () => {
    const onSelect = vi.fn();
    render(<AnswerOptions options={OPTIONS} onSelect={onSelect} />);
    fireEvent.click(radio(/Retire it/));
    expect(onSelect).toHaveBeenCalledWith(1);
    expect(radio(/Retire it/).getAttribute("aria-checked")).toBe("true");
    expect(radio(/Retire it/).tabIndex).toBe(0);
    expect(radio(/Still true/).tabIndex).toBe(-1);
    expect(screen.getByRole("button", { name: "Answer with 2" })).toBeDefined();
  });

  it("chooses none and goes back to Answer", () => {
    const onSelect = vi.fn();
    render(<AnswerOptions options={OPTIONS} onSelect={onSelect} />);
    fireEvent.click(radio(/Retire it/));
    fireEvent.click(radio(/None of these/));
    expect(onSelect).toHaveBeenLastCalledWith("none");
    expect(screen.getByRole("button", { name: "Answer" })).toBeDefined();
  });

  it("moves and chooses with the arrow keys, through None of these and round", () => {
    const onSelect = vi.fn();
    render(<AnswerOptions options={OPTIONS} onSelect={onSelect} />);
    radio(/Still true/).focus();
    expect(fireEvent.keyDown(radio(/Still true/), { key: "ArrowDown" })).toBe(false);
    expect(document.activeElement).toBe(radio(/Retire it/));
    expect(onSelect).toHaveBeenLastCalledWith(1);
    fireEvent.keyDown(radio(/Retire it/), { key: "ArrowDown" });
    expect(document.activeElement).toBe(radio(/None of these/));
    expect(onSelect).toHaveBeenLastCalledWith("none");
    fireEvent.keyDown(radio(/None of these/), { key: "ArrowRight" });
    expect(document.activeElement).toBe(radio(/Still true/));
    fireEvent.keyDown(radio(/Still true/), { key: "End" });
    expect(document.activeElement).toBe(radio(/None of these/));
    fireEvent.keyDown(radio(/None of these/), { key: "Home" });
    expect(document.activeElement).toBe(radio(/Still true/));
    expect(onSelect).toHaveBeenLastCalledWith(0);
  });

  it("leaves out the None of these row from the arrow keys when it is off", () => {
    render(<AnswerOptions options={OPTIONS} none={false} />);
    radio(/Retire it/).focus();
    fireEvent.keyDown(radio(/Retire it/), { key: "ArrowDown" });
    expect(document.activeElement).toBe(radio(/Still true/));
  });

  it("calls onSubmit from the answer button and hands the note up", async () => {
    const onSubmit = vi.fn();
    const onNoteChange = vi.fn();
    render(
      <AnswerOptions
        options={OPTIONS}
        onSubmit={onSubmit}
        onNoteChange={onNoteChange}
        noteValue=""
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Answer" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Because." } });
    expect(onNoteChange).toHaveBeenCalledTimes(1);
  });

  it("is the caller's when it is given selected and onSelect", () => {
    function Question() {
      const [selected, setSelected] = useState<number | "none" | null>(0);
      return <AnswerOptions options={OPTIONS} selected={selected} onSelect={setSelected} />;
    }
    render(<Question />);
    expect(radio(/Still true/).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(radio(/Retire it/));
    expect(radio(/Retire it/).getAttribute("aria-checked")).toBe("true");
    expect(radio(/Still true/).getAttribute("aria-checked")).toBe("false");
  });

  it("starts on the answer it is given without a handler", () => {
    render(<AnswerOptions options={OPTIONS} selected={1} />);
    expect(radio(/Retire it/).getAttribute("aria-checked")).toBe("true");
    expect(radio(/Retire it/).tabIndex).toBe(0);
  });
});

describe("FoldedRow", () => {
  it("shows its body and flips Show and Hide when the head is pressed", async () => {
    const user = userEvent.setup();
    render(
      <FoldedRow label="Held up" value="4 times" summary="last 17 Sep">
        <p>Each is a session that cited this entry.</p>
      </FoldedRow>,
    );
    const head = screen.getByRole("button", { name: /Held up/ });
    expect(head.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText(/Each is a session/)).toBeNull();
    await user.click(head);
    expect(head.getAttribute("aria-expanded")).toBe("true");
    expect(head.textContent).toContain("Hide");
    expect(screen.getByText(/Each is a session/).parentElement?.id).toBe(
      head.getAttribute("aria-controls"),
    );
    await user.keyboard("{Enter}");
    expect(head.getAttribute("aria-expanded")).toBe("false");
    expect(head.textContent).toContain("Show");
  });
});

function numeral(container: HTMLElement): string {
  return container.querySelector(".gt-ring-num")?.textContent ?? "";
}

describe("RingMeter", () => {
  it("shows the first value as it is, and the arc already at it", () => {
    const { container } = render(<RingMeter value={44} />);
    expect(numeral(container)).toBe("44");
    expect(container.querySelector(".gt-ring-arc")?.getAttribute("stroke-dashoffset")).toBe("77.4");
  });

  it("counts the numeral up to a new value rather than jumping", async () => {
    const { container, rerender } = render(<RingMeter value={20} />);
    rerender(<RingMeter value={80} />);
    expect(numeral(container)).toBe("20");
    expect(container.querySelector(".gt-ring-arc")?.getAttribute("stroke-dashoffset")).toBe("27.6");
    await waitFor(() => expect(numeral(container)).toBe("80"), { timeout: 2000 });
  });

  it("sets the numeral directly with reduced motion", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: true,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    const { container, rerender } = render(<RingMeter value={20} />);
    await act(async () => {
      rerender(<RingMeter value={80} />);
    });
    expect(numeral(container)).toBe("80");
  });

  it("follows the preference when it changes", async () => {
    let listener: ((event: { matches: boolean }) => void) | undefined;
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: false,
      media: query,
      addEventListener: (_: string, callback: (event: { matches: boolean }) => void) => {
        listener = callback;
      },
      removeEventListener: () => undefined,
    }));
    const { container, rerender } = render(<RingMeter value={20} />);
    await act(async () => {
      listener?.({ matches: true });
    });
    await act(async () => {
      rerender(<RingMeter value={70} />);
    });
    expect(numeral(container)).toBe("70");
  });
});
