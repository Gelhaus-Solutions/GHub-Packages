import type { HTMLAttributes } from "react";
import { cx } from "./cx.js";
import { Icon, type IconName } from "./icon.js";

/** A destination in the rail or the phone tab bar. */
export interface NavItem {
  key: string;
  label: string;
  icon?: IconName;
  href?: string;
  count?: number;
  countTone?: "neutral" | "inverse" | "question" | "attention";
}

interface TabBarOwn {
  items: NavItem[];
  active?: string;
  onChange?: (key: string) => void;
  /** The accessible name of the bar. */
  label?: string;
}
export type TabBarProps = TabBarOwn &
  Omit<HTMLAttributes<HTMLElement>, keyof TabBarOwn | "onChange">;

/**
 * The phone tab bar: three to five destinations, icon over label. A
 * navigation landmark of buttons, the current one marked with `aria-current`.
 */
export function TabBar({ items = [], active, onChange, label, className, ...rest }: TabBarProps) {
  return (
    <nav {...rest} className={cx("gt-tabbar", className)} aria-label={label}>
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          className="gt-tabbar-item"
          aria-current={active === item.key ? "page" : undefined}
          onClick={onChange ? () => onChange(item.key) : undefined}
        >
          {item.icon ? <Icon name={item.icon} size={20} strokeWidth={1.7} /> : null}
          {item.label}
        </button>
      ))}
    </nav>
  );
}
