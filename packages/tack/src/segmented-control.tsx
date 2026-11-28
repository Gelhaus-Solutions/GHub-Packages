"use client";

import { useRef, type HTMLAttributes, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "./cx.js";
import { nextIndex } from "./roving.js";
import { useControllable } from "./use-controllable.js";

export interface SegmentOption {
  value: string;
  label?: ReactNode;
  count?: number;
}

interface SegmentedControlOwn {
  options: Array<string | SegmentOption>;
  value?: string;
  onChange?: (value: string) => void;
  size?: "sm" | "md";
  /** The accessible name of the group. */
  label?: string;
}
export type SegmentedControlProps = SegmentedControlOwn &
  Omit<HTMLAttributes<HTMLDivElement>, keyof SegmentedControlOwn | "onChange">;

/**
 * Two or three choices that switch a view. More than three is a Dropdown.
 * One tab stop; the arrow keys, Home and End choose, as in a radio group.
 */
export function SegmentedControl({
  options = [],
  value,
  onChange,
  size = "sm",
  label,
  className,
  ...rest
}: SegmentedControlProps) {
  const items = options.map((option) =>
    typeof option === "string"
      ? { value: option, label: option as ReactNode, count: undefined }
      : { value: option.value, label: option.label ?? option.value, count: option.count },
  );
  const [current, choose] = useControllable<string>(
    value,
    onChange,
    value ?? items[0]?.value ?? "",
  );
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const selectedIndex = items.findIndex((item) => item.value === current);
  const tabStop = selectedIndex >= 0 ? selectedIndex : 0;

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number): void {
    const next = nextIndex(event.key, index, items.length, "both");
    const target = next === null ? undefined : items[next];
    if (next === null || target === undefined) return;
    event.preventDefault();
    choose(target.value);
    buttons.current[next]?.focus();
  }

  return (
    <div
      {...rest}
      className={cx("gt-seg", size === "md" && "gt-seg-md", className)}
      role="radiogroup"
      aria-label={label}
    >
      {items.map((item, index) => (
        <button
          key={item.value}
          ref={(node) => {
            buttons.current[index] = node;
          }}
          type="button"
          role="radio"
          className="gt-seg-item"
          aria-checked={current === item.value}
          tabIndex={index === tabStop ? 0 : -1}
          onClick={() => choose(item.value)}
          onKeyDown={(event) => onKeyDown(event, index)}
        >
          {item.label}
          {item.count != null ? ` ${item.count}` : null}
        </button>
      ))}
    </div>
  );
}
