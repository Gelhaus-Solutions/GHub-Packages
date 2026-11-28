"use client";

import { useRef, type HTMLAttributes, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "./cx.js";
import { nextIndex } from "./roving.js";
import { useControllable } from "./use-controllable.js";

export interface TabItem {
  value: string;
  label: ReactNode;
  count?: number;
  /** The id of the panel this tab controls. */
  controls?: string;
  /** The id of the tab, for the panel's `aria-labelledby`. */
  id?: string;
}

interface TabsOwn {
  tabs: TabItem[];
  value?: string;
  onChange?: (value: string) => void;
  /** The accessible name of the tab list. */
  label?: string;
}
export type TabsProps = TabsOwn & Omit<HTMLAttributes<HTMLDivElement>, keyof TabsOwn | "onChange">;

/**
 * Underline tabs for routes of one thing. One tab stop; the arrow keys, Home
 * and End move and select.
 */
export function Tabs({ tabs = [], value, onChange, label, className, ...rest }: TabsProps) {
  const [current, choose] = useControllable<string>(value, onChange, value ?? tabs[0]?.value ?? "");
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const selectedIndex = tabs.findIndex((tab) => tab.value === current);
  const tabStop = selectedIndex >= 0 ? selectedIndex : 0;

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number): void {
    const next = nextIndex(event.key, index, tabs.length, "horizontal");
    const target = next === null ? undefined : tabs[next];
    if (next === null || target === undefined) return;
    event.preventDefault();
    choose(target.value);
    buttons.current[next]?.focus();
  }

  return (
    <div {...rest} className={cx("gt-tabs", className)} role="tablist" aria-label={label}>
      {tabs.map((tab, index) => (
        <button
          key={tab.value}
          ref={(node) => {
            buttons.current[index] = node;
          }}
          id={tab.id}
          type="button"
          role="tab"
          className="gt-tab"
          aria-selected={current === tab.value}
          aria-controls={tab.controls}
          tabIndex={index === tabStop ? 0 : -1}
          onClick={() => choose(tab.value)}
          onKeyDown={(event) => onKeyDown(event, index)}
        >
          {tab.label}
          {tab.count != null ? <span className="gt-tab-count">{tab.count}</span> : null}
        </button>
      ))}
    </div>
  );
}
