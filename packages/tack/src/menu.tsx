"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cx } from "./cx.js";
import { Icon, type IconName } from "./icon.js";
import { nextIndex } from "./roving.js";
import type { Tone } from "./tone.js";

export interface MenuItem {
  icon?: IconName;
  tone?: Tone;
  label: ReactNode;
  raw?: string;
  count?: number;
  selected?: boolean;
  /** Identifies the item to `onSelect` and to typeahead. */
  value?: string;
}

export interface MenuGroup {
  label?: string;
  items?: MenuItem[];
  empty?: string;
}

export interface MenuPosition {
  group: number;
  item: number;
}

interface MenuOwn {
  groups: MenuGroup[];
  footer?: ReactNode;
  width?: number;
  /** The accessible name of the list. */
  label?: string;
  /** The id of the list, for `aria-controls` on whatever opens it. */
  listId?: string;
  /** Moves focus into the list on mount. */
  autoFocus?: boolean;
  /** Makes the menu interactive: keyboard, pointer, `aria-activedescendant`. */
  onSelect?: (item: MenuItem, at: MenuPosition) => void;
  /** Called on Escape and on Tab. */
  onClose?: () => void;
}
export type MenuProps = MenuOwn & Omit<HTMLAttributes<HTMLDivElement>, keyof MenuOwn>;

interface Row {
  item: MenuItem;
  at: MenuPosition;
  index: number;
}

/**
 * A popover menu on `surface-4`, grouped, with icons, raw names and counts.
 * A listbox: without `onSelect` it is drawn only; with it, arrow keys, Home,
 * End, typeahead, Enter and Space, and Escape through `onClose`.
 */
export function Menu({
  groups = [],
  footer,
  width = 330,
  label,
  listId,
  autoFocus,
  onSelect,
  onClose,
  className,
  style,
  ...rest
}: MenuProps) {
  const base = useId();
  const id = listId ?? `${base}-list`;
  const interactive = onSelect !== undefined;
  const list = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });

  let counter = 0;
  const grouped: Row[][] = groups.map((group, groupIndex) =>
    (group.items ?? []).map((item, itemIndex) => ({
      item,
      at: { group: groupIndex, item: itemIndex },
      index: counter++,
    })),
  );
  const rows = grouped.flat();
  const selectedRow = rows.find((row) => row.item.selected);
  const [active, setActive] = useState(selectedRow?.index ?? 0);
  const current = Math.min(active, Math.max(rows.length - 1, 0));
  const optionId = (index: number): string => `${base}-option-${index}`;

  useEffect(() => {
    if (autoFocus && interactive) list.current?.focus();
    // Focus once, when the menu appears.
  }, []);

  useEffect(() => {
    if (interactive)
      document.getElementById(optionId(current))?.scrollIntoView?.({ block: "nearest" });
  }, [current]);

  function select(row: Row | undefined): void {
    if (row !== undefined) onSelect?.(row.item, row.at);
  }

  function typeahead(character: string): void {
    const now = Date.now();
    const state = typed.current;
    state.text = now - state.at > 500 ? character : state.text + character;
    state.at = now;
    const options = [...(list.current?.querySelectorAll('[role="option"]') ?? [])];
    const text = state.text.toLowerCase();
    const start = state.text.length === 1 ? current + 1 : current;
    for (let step = 0; step < options.length; step++) {
      const index = (start + step) % options.length;
      if ((options[index]?.textContent ?? "").trim().toLowerCase().startsWith(text)) {
        setActive(index);
        return;
      }
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (!interactive) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose?.();
      return;
    }
    if (event.key === "Tab") {
      onClose?.();
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      select(rows[current]);
      return;
    }
    const next = nextIndex(event.key, current, rows.length, "vertical", false);
    if (next !== null) {
      event.preventDefault();
      setActive(next);
      return;
    }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      typeahead(event.key);
    }
  }

  return (
    <div {...rest} className={cx("gt-menu", className)} style={{ width, ...style }}>
      <div
        ref={list}
        id={id}
        className="gt-menu-list"
        role="listbox"
        aria-label={label}
        tabIndex={interactive ? -1 : undefined}
        aria-activedescendant={interactive && rows.length > 0 ? optionId(current) : undefined}
        onKeyDown={onKeyDown}
      >
        {groups.map((group, groupIndex) => {
          const labelId = `${base}-group-${groupIndex}`;
          const groupRows = grouped[groupIndex] ?? [];
          return (
            <div key={groupIndex} role="group" aria-labelledby={group.label ? labelId : undefined}>
              {group.label ? (
                <div id={labelId} className="gt-menu-group">
                  {group.label}
                </div>
              ) : null}
              {groupRows.length > 0 ? (
                groupRows.map(({ item, at, index }) => (
                  <div
                    key={index}
                    id={optionId(index)}
                    className="gt-menu-item"
                    role="option"
                    aria-selected={item.selected ? true : false}
                    data-active={interactive && index === current ? "true" : undefined}
                    onClick={interactive ? () => onSelect?.(item, at) : undefined}
                    onMouseMove={interactive ? () => setActive(index) : undefined}
                  >
                    {item.icon ? <Icon name={item.icon} size={13} color={item.tone} /> : null}
                    <span>{item.label}</span>
                    {item.raw ? <span className="gt-menu-raw">{item.raw}</span> : null}
                    {item.count != null ? (
                      <span className="gt-menu-count">{item.count}</span>
                    ) : null}
                  </div>
                ))
              ) : group.empty ? (
                <div className="gt-menu-empty">{group.empty}</div>
              ) : null}
            </div>
          );
        })}
      </div>
      {footer ? <div className="gt-menu-foot">{footer}</div> : null}
    </div>
  );
}
