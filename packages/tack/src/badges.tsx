import type { HTMLAttributes } from "react";
import { cx } from "./cx.js";
import { Icon, type IconName } from "./icon.js";

interface TagOwn {
  icon?: IconName;
}
export type TagProps = TagOwn & Omit<HTMLAttributes<HTMLSpanElement>, keyof TagOwn>;

/** A kind tag or raw name in mono. It is not a status: never colour a tag. */
export function Tag({ icon, children, className, ...rest }: TagProps) {
  return (
    <span {...rest} className={cx("gt-tag", className)}>
      {icon ? <Icon name={icon} size={10} /> : null}
      {children}
    </span>
  );
}

interface PillOwn {
  tone?: "neutral" | "accent" | "working" | "attention" | "question" | "failed" | "paused";
  dashed?: boolean;
  icon?: IconName;
}
export type PillProps = PillOwn & Omit<HTMLAttributes<HTMLSpanElement>, keyof PillOwn>;

/** A tinted pill: a tone at 12 percent behind its own text. */
export function Pill({ tone = "neutral", dashed, icon, children, className, ...rest }: PillProps) {
  return (
    <span
      {...rest}
      className={cx(
        "gt-pill",
        tone !== "neutral" && `gt-pill-${tone}`,
        dashed && "gt-pill-dashed",
        className,
      )}
    >
      {icon ? <Icon name={icon} size={11} strokeWidth={2} /> : null}
      {children}
    </span>
  );
}

interface CountPillOwn {
  tone?: "neutral" | "inverse" | "question" | "attention";
}
export type CountPillProps = CountPillOwn &
  Omit<HTMLAttributes<HTMLSpanElement>, keyof CountPillOwn>;

/** A count beside a nav item, a heading or a filter. Hide it at zero unless zero is the news. */
export function CountPill({ tone = "neutral", className, ...rest }: CountPillProps) {
  return (
    <span
      {...rest}
      className={cx("gt-count", tone !== "neutral" && `gt-count-${tone}`, className)}
    />
  );
}
