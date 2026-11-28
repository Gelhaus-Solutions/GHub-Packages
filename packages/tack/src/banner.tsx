import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./cx.js";
import { Icon, type IconName } from "./icon.js";
import { renderSlot, type Slot } from "./slot.js";

interface BannerOwn {
  /** `attention` on `bg-banner` while a restriction is live; `neutral` on `surface-2` for a background state. */
  tone?: "attention" | "neutral";
  icon?: IconName;
  /** Replaces the icon, such as a hollow `StatusDot`. */
  lead?: Slot;
  title: ReactNode;
  text?: ReactNode;
  /** When it applies until. */
  meta?: ReactNode;
  action?: ReactNode;
}
export type BannerProps = BannerOwn & Omit<HTMLAttributes<HTMLDivElement>, keyof BannerOwn>;

/** A banner across the top of every screen while something applies to the whole app. */
export function Banner({
  tone = "attention",
  icon = "info",
  lead,
  title,
  text,
  meta,
  action,
  className,
  ...rest
}: BannerProps) {
  return (
    <div role="status" {...rest} className={cx("gt-banner", `gt-banner-${tone}`, className)}>
      {lead ? (
        renderSlot(lead)
      ) : (
        <Icon name={icon} size={14} color={tone === "neutral" ? "idle" : tone} />
      )}
      <span className="gt-banner-title">{title}</span>
      {text ? <span className="gt-banner-text">{text}</span> : null}
      {meta ? <span className="gt-banner-when">{meta}</span> : null}
      {action || null}
    </div>
  );
}
