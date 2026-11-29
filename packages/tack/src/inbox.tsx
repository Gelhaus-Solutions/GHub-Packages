import type { HTMLAttributes, ReactNode } from "react";
import { activateOnKey } from "./activate.js";
import { Button } from "./button.js";
import { cx } from "./cx.js";
import { Icon, type IconName } from "./icon.js";
import { renderSlot, type Slot } from "./slot.js";
import { toneColor, type Tone } from "./tone.js";

/** A queue or inbox kind: a word, an icon and a tone. */
export interface KindPreset {
  label: string;
  icon?: IconName;
  tone?: Tone;
  verb?: string;
}

interface InboxItemOwn {
  /** `{ label, icon, tone }`, or a bare label. A kind an app does not know keeps its raw name. */
  kind: KindPreset | string;
  summary: ReactNode;
  /** An `Address`, or a mono string in rows. */
  who?: Slot;
  age?: string;
  /** Holds something up: a 3 px bar in the kind's tone. */
  blocking?: boolean;
  selected?: boolean;
  /** `card` is the list item with a two line summary; `row` is one line with a 112 px kind column and an action. */
  layout?: "card" | "row";
  priority?: string;
  action?: string;
  onAction?: () => void;
}
export type InboxItemProps = InboxItemOwn &
  Omit<HTMLAttributes<HTMLDivElement>, keyof InboxItemOwn>;

/**
 * Something waiting on someone: a kind, a summary, who it is from, its age.
 * The card is an option and belongs in an element with `role="listbox"`; with
 * an `onClick` it takes focus and Enter and Space select it. With `role="button"`
 * it is a button in a plain list instead, `selected` read as pressed, so a
 * control such as a checkbox can stand beside it, which an option cannot hold.
 */
export function InboxItem({
  kind,
  summary,
  who,
  age,
  blocking,
  selected,
  layout = "card",
  priority,
  action,
  onAction,
  className,
  style,
  onClick,
  ...rest
}: InboxItemProps) {
  const preset: KindPreset = typeof kind === "string" ? { label: kind } : kind;
  const tone = preset.tone || "secondary";
  const bar = blocking ? { borderLeft: `3px solid ${toneColor(tone)}` } : undefined;

  if (layout === "row") {
    return (
      <div
        {...rest}
        onClick={onClick}
        className={cx("gt-qrow", className)}
        style={{ ...bar, ...style }}
      >
        <span className="gt-qrow-kind" style={{ color: toneColor(tone) }}>
          {preset.icon ? <Icon name={preset.icon} size={13} /> : null}
          {preset.label}
        </span>
        <span className="gt-qrow-summary">{summary}</span>
        {priority ? (
          <span className="gt-row-trail" style={{ color: "var(--text-tertiary)" }}>
            {priority}
          </span>
        ) : null}
        {who ? <span className="gt-qrow-agent">{renderSlot(who)}</span> : null}
        <span className="gt-qrow-age">{age}</span>
        {action ? (
          <span className="gt-qrow-action">
            <Button size="sm" variant="strong" onClick={onAction}>
              {action}
            </Button>
          </span>
        ) : null}
      </div>
    );
  }

  const asButton = rest.role === "button";
  return (
    <div
      role="option"
      tabIndex={onClick || asButton ? 0 : undefined}
      onKeyDown={onClick ? activateOnKey : undefined}
      {...rest}
      onClick={onClick}
      className={cx("gt-qcard", className)}
      aria-selected={asButton ? undefined : selected ? true : false}
      aria-pressed={asButton ? (selected ? true : false) : undefined}
      style={{ ...bar, ...style }}
    >
      <div className="gt-qcard-head">
        {preset.icon ? <Icon name={preset.icon} size={13} color={tone} /> : null}
        <span className="gt-qcard-kind" style={{ color: toneColor(tone) }}>
          {preset.label}
        </span>
        <span className="gt-qcard-age">{age}</span>
      </div>
      <span className="gt-qcard-summary">{summary}</span>
      {renderSlot(who)}
    </div>
  );
}

interface StepBarOwn {
  icon?: IconName;
  iconTone?: Tone;
  title: ReactNode;
  index?: number;
  total?: number;
  next?: ReactNode;
  previousLabel?: string;
  skipLabel?: string;
  stopLabel?: string;
  onPrevious?: () => void;
  onSkip?: () => void;
  onStop?: () => void;
}
export type StepBarProps = StepBarOwn & Omit<HTMLAttributes<HTMLDivElement>, keyof StepBarOwn>;

/**
 * The bar above an item while working through a set one at a time. K and J are
 * hints: the app binds the keys. Skipping never dismisses.
 */
export function StepBar({
  icon = "halt",
  iconTone = "attention",
  title,
  index = 1,
  total = 1,
  next,
  previousLabel = "Previous",
  skipLabel = "Skip for now",
  stopLabel = "Stop",
  onPrevious,
  onSkip,
  onStop,
  className,
  ...rest
}: StepBarProps) {
  return (
    <div {...rest} className={cx("gt-wtbar", className)}>
      <Icon name={icon} size={14} color={iconTone} />
      <span className="gt-wtbar-title">{title}</span>
      <span className="gt-wtbar-pos">
        {index} of {total}
      </span>
      <span className="gt-wtbar-pips" aria-hidden="true">
        {Array.from({ length: total }).map((_, position) => (
          <span
            key={position}
            className={cx(
              "gt-wtbar-pip",
              position < index - 1 && "gt-wtbar-pip-done",
              position === index - 1 && "gt-wtbar-pip-now",
            )}
          />
        ))}
      </span>
      {next ? <span className="gt-wtbar-next">{next}</span> : null}
      <span className="gt-wtbar-actions">
        <Button size="sm" kbd="K" onClick={onPrevious}>
          {previousLabel}
        </Button>
        <Button size="sm" variant="strong" kbd="J" onClick={onSkip}>
          {skipLabel}
        </Button>
        <Button
          size="sm"
          variant="link"
          onClick={onStop}
          style={{ color: "var(--text-secondary)" }}
        >
          {stopLabel}
        </Button>
      </span>
    </div>
  );
}
