// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Dropdown, Menu, type MenuGroup } from "./index.js";

afterEach(cleanup);

const GROUPS: MenuGroup[] = [
  {
    label: "Answer",
    items: [
      { label: "Decision", raw: "decision", value: "decision" },
      { label: "Needs a person", raw: "needs_human", value: "needs_human" },
    ],
  },
  {
    label: "Review",
    items: [
      { label: "Halt", value: "halt" },
      { label: "Restriction", value: "restriction" },
    ],
  },
];

function activeOption(list: HTMLElement): HTMLElement {
  const id = list.getAttribute("aria-activedescendant");
  const option = id === null ? null : document.getElementById(id);
  if (option === null) throw new Error("no active option");
  return option;
}

function setup() {
  const onSelect = vi.fn();
  const onClose = vi.fn();
  render(<Menu groups={GROUPS} label="Kind" autoFocus onSelect={onSelect} onClose={onClose} />);
  const list = screen.getByRole("listbox", { name: "Kind" });
  return { list, onSelect, onClose };
}

describe("Menu", () => {
  it("takes focus on mount and starts on the first option", () => {
    const { list } = setup();
    expect(document.activeElement).toBe(list);
    expect(activeOption(list).textContent).toContain("Decision");
    expect(activeOption(list).getAttribute("data-active")).toBe("true");
  });

  it("starts on the selected option", () => {
    render(
      <Menu
        label="Kind"
        groups={[{ items: [{ label: "A" }, { label: "B", selected: true }] }]}
        onSelect={() => undefined}
      />,
    );
    expect(activeOption(screen.getByRole("listbox")).textContent).toBe("B");
  });

  it("moves through the options across groups with the arrows, Home and End, and stops at the ends", () => {
    const { list } = setup();
    fireEvent.keyDown(list, { key: "ArrowDown" });
    expect(activeOption(list).textContent).toContain("Needs a person");
    fireEvent.keyDown(list, { key: "ArrowDown" });
    expect(activeOption(list).textContent).toContain("Halt");
    fireEvent.keyDown(list, { key: "End" });
    expect(activeOption(list).textContent).toContain("Restriction");
    fireEvent.keyDown(list, { key: "ArrowDown" });
    expect(activeOption(list).textContent).toContain("Restriction");
    fireEvent.keyDown(list, { key: "Home" });
    expect(activeOption(list).textContent).toContain("Decision");
    fireEvent.keyDown(list, { key: "ArrowUp" });
    expect(activeOption(list).textContent).toContain("Decision");
  });

  it("chooses the active option with Enter and with Space, and says where it is", () => {
    const { list, onSelect } = setup();
    fireEvent.keyDown(list, { key: "ArrowDown" });
    expect(fireEvent.keyDown(list, { key: "Enter" })).toBe(false);
    expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ value: "needs_human" }), {
      group: 0,
      item: 1,
    });
    fireEvent.keyDown(list, { key: "End" });
    fireEvent.keyDown(list, { key: " " });
    expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ value: "restriction" }), {
      group: 1,
      item: 1,
    });
  });

  it("closes on Escape, and on Tab without stopping the Tab", () => {
    const { list, onClose } = setup();
    expect(fireEvent.keyDown(list, { key: "Escape" })).toBe(false);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(fireEvent.keyDown(list, { key: "Tab" })).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("chooses on click, and makes the option under the pointer the active one", () => {
    const { list, onSelect } = setup();
    const halt = screen.getByRole("option", { name: "Halt" });
    fireEvent.mouseMove(halt);
    expect(activeOption(list)).toBe(halt);
    fireEvent.click(halt);
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ value: "halt" }), {
      group: 1,
      item: 0,
    });
  });

  it("jumps to an option by typing the start of its name, a pause starting the word again", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const { list } = setup();
      fireEvent.keyDown(list, { key: "r" });
      expect(activeOption(list).textContent).toContain("Restriction");
      vi.advanceTimersByTime(600);
      fireEvent.keyDown(list, { key: "h" });
      expect(activeOption(list).textContent).toContain("Halt");
      vi.advanceTimersByTime(600);
      fireEvent.keyDown(list, { key: "n" });
      fireEvent.keyDown(list, { key: "e" });
      expect(activeOption(list).textContent).toContain("Needs a person");
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not react to keys while it is only drawn", () => {
    render(<Menu label="Kind" groups={GROUPS} />);
    const list = screen.getByRole("listbox", { name: "Kind" });
    expect(list.getAttribute("aria-activedescendant")).toBeNull();
    expect(fireEvent.keyDown(list, { key: "ArrowDown" })).toBe(true);
  });
});

describe("Dropdown", () => {
  function setup() {
    const onSelect = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <Dropdown
        label="Kind"
        value="Any kind"
        groups={GROUPS}
        onSelect={onSelect}
        onOpenChange={onOpenChange}
      />,
    );
    const trigger = screen.getByRole("button", { name: "Kind Any kind" });
    return { trigger, onSelect, onOpenChange, user: userEvent.setup() };
  }

  it("opens a listbox on click, named by its label and wired to the trigger", async () => {
    const { trigger, user } = setup();
    expect(trigger.getAttribute("aria-haspopup")).toBe("listbox");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("listbox")).toBeNull();
    await user.click(trigger);
    const list = screen.getByRole("listbox", { name: "Kind" });
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(trigger.getAttribute("aria-controls")).toBe(list.id);
    expect(document.activeElement).toBe(list);
  });

  it("closes on a second click on the trigger", async () => {
    const { trigger, user } = setup();
    await user.click(trigger);
    await user.click(trigger);
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("opens on ArrowDown and ArrowUp from the trigger", () => {
    const { trigger } = setup();
    trigger.focus();
    expect(fireEvent.keyDown(trigger, { key: "ArrowDown" })).toBe(false);
    expect(screen.getByRole("listbox")).toBeDefined();
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
    fireEvent.keyDown(trigger, { key: "ArrowUp" });
    expect(screen.getByRole("listbox")).toBeDefined();
  });

  it("chooses with the keyboard, then closes and returns focus to the trigger", async () => {
    const { trigger, onSelect, user } = setup();
    await user.click(trigger);
    await user.keyboard("{ArrowDown}{Enter}");
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ value: "needs_human" }), {
      group: 0,
      item: 1,
    });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("chooses with the pointer and returns focus to the trigger", async () => {
    const { trigger, onSelect, user } = setup();
    await user.click(trigger);
    await user.click(screen.getByRole("option", { name: "Halt" }));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ value: "halt" }), {
      group: 1,
      item: 0,
    });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("closes on Escape and on Tab, each returning focus to the trigger", async () => {
    const { trigger, user } = setup();
    await user.click(trigger);
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(trigger);
    await user.click(trigger);
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "Tab" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("closes on a press outside, and keeps focus where the press put it", async () => {
    const { trigger, user } = setup();
    await user.click(trigger);
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("reports opening and closing", async () => {
    const { trigger, onOpenChange, user } = setup();
    await user.click(trigger);
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    await user.click(trigger);
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("is the caller's while open is given", async () => {
    const onOpenChange = vi.fn();
    render(
      <Dropdown value="Any" open groups={GROUPS} onOpenChange={onOpenChange} aria-label="Kind" />,
    );
    expect(screen.getByRole("listbox", { name: "Kind" })).toBeDefined();
    await userEvent.setup().click(screen.getByRole("button", { name: "Kind" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.getByRole("listbox")).toBeDefined();
  });

  it("is a plain trigger without groups: it calls onClick and opens nothing", async () => {
    const onClick = vi.fn();
    render(<Dropdown value="Any project" onClick={onClick} />);
    const trigger = screen.getByRole("button", { name: "Any project" });
    await userEvent.setup().click(trigger);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(trigger.getAttribute("aria-expanded")).toBeNull();
  });

  it("hands its ref to the trigger", () => {
    const ref = createRef<HTMLButtonElement>();
    render(<Dropdown ref={ref} value="Any" />);
    expect(ref.current?.tagName).toBe("BUTTON");
  });
});
