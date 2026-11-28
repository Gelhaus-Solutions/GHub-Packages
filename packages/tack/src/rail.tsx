import type { HTMLAttributes, ReactNode } from "react";
import { CountPill } from "./badges.js";
import { Lockup, type Brand } from "./brand.js";
import { cx } from "./cx.js";
import { SearchField } from "./fields.js";
import { Icon } from "./icon.js";
import type { NavItem } from "./tab-bar.js";
import { toneColor, type Tone } from "./tone.js";

export interface RailSectionItem {
  key?: string;
  label: ReactNode;
  tone?: Tone;
  count?: number;
}

export interface RailSection {
  label: ReactNode;
  items?: RailSectionItem[];
  onAdd?: () => void;
  addLabel?: string;
}

interface RailOwn {
  brand?: Brand;
  /** The jump field, or `false` for none. */
  search?: { placeholder?: string; kbd?: string } | false;
  items: NavItem[];
  active?: string;
  counts?: Record<string, number>;
  /** Optional sections such as Pinned. */
  sections?: RailSection[];
  /** A `MeterCard` and a `ConnectionStatus`. */
  footer?: ReactNode;
  /** Called with the key instead of following the item's `href`. */
  onNavigate?: (key: string) => void;
}
export type RailProps = RailOwn & Omit<HTMLAttributes<HTMLElement>, keyof RailOwn>;

/** The 236 px desktop rail: lockup, jump field, destinations, optional sections and a footer. */
export function Rail({
  brand = { name: "" },
  search = { placeholder: "Jump to", kbd: "⌘K" },
  items = [],
  active,
  counts = {},
  sections = [],
  footer,
  onNavigate,
  className,
  ...rest
}: RailProps) {
  return (
    <nav
      aria-label={typeof brand.name === "string" && brand.name ? brand.name : "Navigation"}
      {...rest}
      className={cx("gt-rail", className)}
    >
      <div className="gt-rail-logo">
        <Lockup mark={brand.mark} name={brand.name} subtitle={brand.subtitle} />
      </div>
      {search ? (
        <div className="gt-rail-search">
          <SearchField variant="rail" placeholder={search.placeholder} kbd={search.kbd} />
        </div>
      ) : null}
      <div className="gt-rail-nav">
        {items.map((item) => {
          const count = item.count != null ? item.count : counts[item.key];
          return (
            <a
              key={item.key}
              className="gt-nav"
              href={item.href || "#"}
              aria-current={active === item.key ? "page" : undefined}
              onClick={
                onNavigate
                  ? (event) => {
                      event.preventDefault();
                      onNavigate(item.key);
                    }
                  : undefined
              }
            >
              {item.icon ? <Icon name={item.icon} size={15} strokeWidth={1.6} /> : null}
              <span className="gt-nav-label">{item.label}</span>
              {count ? <CountPill tone={item.countTone || "neutral"}>{count}</CountPill> : null}
            </a>
          );
        })}
      </div>
      {sections.map((section, index) => (
        <div key={index} className="gt-rail-pins">
          <div className="gt-rail-pins-head">
            {section.label}
            {section.onAdd ? (
              <button
                type="button"
                className="gt-rail-pins-add"
                aria-label={section.addLabel || "Add"}
                onClick={section.onAdd}
              >
                <Icon name="plus" size={11} strokeWidth={1.9} />
              </button>
            ) : null}
          </div>
          <div className="gt-rail-pins-list">
            {(section.items || []).map((item, itemIndex) => (
              <div key={item.key ?? itemIndex} className="gt-pin">
                {item.tone ? (
                  <span className="gt-pin-dot" style={{ background: toneColor(item.tone) }} />
                ) : null}
                <span className="gt-pin-name">{item.label}</span>
                {item.count != null ? <span className="gt-pin-n">{item.count}</span> : null}
              </div>
            ))}
          </div>
        </div>
      ))}
      {footer ? <div className="gt-rail-foot">{footer}</div> : null}
    </nav>
  );
}
