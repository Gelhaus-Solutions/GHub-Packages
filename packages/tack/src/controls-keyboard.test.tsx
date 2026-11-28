// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Checkbox, SegmentedControl, Tabs, Toggle } from "./index.js";

afterEach(cleanup);

const OPTIONS = [
  { value: "all", label: "All" },
  { value: "open", label: "Open" },
  { value: "closed", label: "Closed" },
];

function radio(name: string): HTMLElement {
  return screen.getByRole("radio", { name });
}

describe("SegmentedControl", () => {
  it("starts on the first option, which is the only tab stop", () => {
    render(<SegmentedControl label="Show" options={OPTIONS} />);
    expect(radio("All").getAttribute("aria-checked")).toBe("true");
    expect(radio("All").tabIndex).toBe(0);
    expect(radio("Open").tabIndex).toBe(-1);
    expect(radio("Closed").tabIndex).toBe(-1);
    expect(screen.getByRole("radiogroup", { name: "Show" })).toBeDefined();
  });

  it("chooses on click and reports it", () => {
    const onChange = vi.fn();
    render(<SegmentedControl options={OPTIONS} onChange={onChange} />);
    fireEvent.click(radio("Open"));
    expect(onChange).toHaveBeenCalledWith("open");
    expect(radio("Open").getAttribute("aria-checked")).toBe("true");
    expect(radio("All").getAttribute("aria-checked")).toBe("false");
    expect(radio("Open").tabIndex).toBe(0);
  });

  it("moves focus and choice with the arrow keys, wrapping at both ends", () => {
    const onChange = vi.fn();
    render(<SegmentedControl options={OPTIONS} onChange={onChange} />);
    radio("All").focus();
    expect(fireEvent.keyDown(radio("All"), { key: "ArrowRight" })).toBe(false);
    expect(document.activeElement).toBe(radio("Open"));
    expect(onChange).toHaveBeenLastCalledWith("open");
    fireEvent.keyDown(radio("Open"), { key: "ArrowDown" });
    expect(document.activeElement).toBe(radio("Closed"));
    fireEvent.keyDown(radio("Closed"), { key: "ArrowRight" });
    expect(document.activeElement).toBe(radio("All"));
    fireEvent.keyDown(radio("All"), { key: "ArrowLeft" });
    expect(document.activeElement).toBe(radio("Closed"));
    expect(radio("Closed").getAttribute("aria-checked")).toBe("true");
  });

  it("goes to the first and last with Home and End, and leaves other keys alone", () => {
    render(<SegmentedControl options={OPTIONS} />);
    radio("All").focus();
    fireEvent.keyDown(radio("All"), { key: "End" });
    expect(document.activeElement).toBe(radio("Closed"));
    fireEvent.keyDown(radio("Closed"), { key: "Home" });
    expect(document.activeElement).toBe(radio("All"));
    expect(fireEvent.keyDown(radio("All"), { key: "a" })).toBe(true);
  });

  it("takes plain strings as options", () => {
    render(<SegmentedControl options={["Oldest first", "Lowest weight"]} />);
    fireEvent.click(radio("Lowest weight"));
    expect(radio("Lowest weight").getAttribute("aria-checked")).toBe("true");
  });

  it("is the caller's when it is given value and onChange", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <SegmentedControl options={OPTIONS} value="open" onChange={onChange} />,
    );
    fireEvent.click(radio("Closed"));
    expect(onChange).toHaveBeenCalledWith("closed");
    expect(radio("Open").getAttribute("aria-checked")).toBe("true");
    rerender(<SegmentedControl options={OPTIONS} value="closed" onChange={onChange} />);
    expect(radio("Closed").getAttribute("aria-checked")).toBe("true");
  });
});

describe("Tabs", () => {
  const TABS = [
    { value: "overview", label: "Overview" },
    { value: "sessions", label: "Sessions", count: 22 },
    { value: "settings", label: "Settings" },
  ];

  it("is a tab list with the selected tab as the only tab stop", () => {
    render(<Tabs label="Agent" tabs={TABS} />);
    expect(screen.getByRole("tablist", { name: "Agent" })).toBeDefined();
    const overview = screen.getByRole("tab", { name: "Overview" });
    expect(overview.getAttribute("aria-selected")).toBe("true");
    expect(overview.tabIndex).toBe(0);
    expect(screen.getByRole("tab", { name: /Sessions/ }).tabIndex).toBe(-1);
  });

  it("selects on click and reports it", () => {
    const onChange = vi.fn();
    render(<Tabs tabs={TABS} onChange={onChange} />);
    fireEvent.click(screen.getByRole("tab", { name: "Settings" }));
    expect(onChange).toHaveBeenCalledWith("settings");
    expect(screen.getByRole("tab", { name: "Settings" }).getAttribute("aria-selected")).toBe(
      "true",
    );
  });

  it("moves and selects with Left, Right, Home and End, wrapping, and ignores Up and Down", () => {
    render(<Tabs tabs={TABS} />);
    const overview = screen.getByRole("tab", { name: "Overview" });
    overview.focus();
    expect(fireEvent.keyDown(overview, { key: "ArrowRight" })).toBe(false);
    const sessions = screen.getByRole("tab", { name: /Sessions/ });
    expect(document.activeElement).toBe(sessions);
    expect(sessions.getAttribute("aria-selected")).toBe("true");
    expect(fireEvent.keyDown(sessions, { key: "ArrowDown" })).toBe(true);
    expect(document.activeElement).toBe(sessions);
    fireEvent.keyDown(sessions, { key: "End" });
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Settings" }));
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "ArrowRight" });
    expect(document.activeElement).toBe(overview);
    fireEvent.keyDown(overview, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Settings" }));
  });

  it("is the caller's when it is given value and onChange", () => {
    function Routes() {
      const [value, setValue] = useState("settings");
      return <Tabs tabs={TABS} value={value} onChange={setValue} />;
    }
    render(<Routes />);
    expect(screen.getByRole("tab", { name: "Settings" }).getAttribute("aria-selected")).toBe(
      "true",
    );
    fireEvent.click(screen.getByRole("tab", { name: "Overview" }));
    expect(screen.getByRole("tab", { name: "Overview" }).getAttribute("aria-selected")).toBe(
      "true",
    );
  });
});

describe("Toggle", () => {
  it("is a switch, off until it is turned on, and reports each change", () => {
    const onChange = vi.fn();
    render(<Toggle label="Only what applies" onChange={onChange} />);
    const toggle = screen.getByRole("switch", { name: "Only what applies" });
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    expect(onChange).toHaveBeenLastCalledWith(true);
    fireEvent.click(toggle);
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it("turns on with Space and Enter from the keyboard", async () => {
    const user = userEvent.setup();
    render(<Toggle label="Enabled" />);
    await user.tab();
    const toggle = screen.getByRole("switch", { name: "Enabled" });
    expect(document.activeElement).toBe(toggle);
    await user.keyboard(" ");
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    await user.keyboard("{Enter}");
    expect(toggle.getAttribute("aria-checked")).toBe("false");
  });

  it("starts on when checked, and is the caller's with onChange", () => {
    const onChange = vi.fn();
    render(<Toggle label="Held" checked onChange={onChange} />);
    const toggle = screen.getByRole("switch", { name: "Held" });
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(toggle);
    expect(onChange).toHaveBeenCalledWith(false);
    expect(toggle.getAttribute("aria-checked")).toBe("true");
  });

  it("does nothing while disabled, and takes its name from aria-label without a label", () => {
    const onChange = vi.fn();
    render(<Toggle aria-label="Enabled" disabled onChange={onChange} />);
    fireEvent.click(screen.getByRole("switch", { name: "Enabled" }));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("Checkbox", () => {
  it("is named by its label and described by its count, and toggles on click", () => {
    const onChange = vi.fn();
    render(<Checkbox label="Faded" count={3} onChange={onChange} />);
    const box = screen.getByRole("checkbox", { name: "Faded" });
    expect(box.getAttribute("aria-checked")).toBe("false");
    expect(box.tabIndex).toBe(0);
    fireEvent.click(box);
    expect(box.getAttribute("aria-checked")).toBe("true");
    expect(onChange).toHaveBeenLastCalledWith(true);
  });

  it("toggles on Space and on Enter without scrolling the page, and not on other keys", () => {
    render(<Checkbox label="Stale" />);
    const box = screen.getByRole("checkbox", { name: "Stale" });
    expect(fireEvent.keyDown(box, { key: " " })).toBe(false);
    expect(box.getAttribute("aria-checked")).toBe("true");
    expect(fireEvent.keyDown(box, { key: "Enter" })).toBe(false);
    expect(box.getAttribute("aria-checked")).toBe("false");
    expect(fireEvent.keyDown(box, { key: "a" })).toBe(true);
    expect(box.getAttribute("aria-checked")).toBe("false");
  });

  it("starts checked when checked is given, and is the caller's with onChange", () => {
    function Filters() {
      const [on, setOn] = useState(true);
      return <Checkbox label="Flagged" checked={on} onChange={setOn} />;
    }
    render(<Filters />);
    const box = screen.getByRole("checkbox", { name: "Flagged" });
    expect(box.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(box);
    expect(box.getAttribute("aria-checked")).toBe("false");
  });
});
