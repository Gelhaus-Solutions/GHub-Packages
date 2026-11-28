import { useId, type HTMLAttributes, type ReactNode } from "react";
import { activateOnKey } from "./activate.js";
import { Tag } from "./badges.js";
import { Button } from "./button.js";
import { cx } from "./cx.js";
import { Icon, type IconName } from "./icon.js";
import { toneColor, type Tone } from "./tone.js";

interface ListGroupOwn {
  name: ReactNode;
  count?: number;
  icon?: IconName;
  iconColor?: Tone;
}
export type ListGroupProps = ListGroupOwn &
  Omit<HTMLAttributes<HTMLDivElement>, keyof ListGroupOwn>;

/** A heading that groups list rows, usually a project. The rows are a listbox named by the heading. */
export function ListGroup({
  name,
  count,
  icon = "project",
  iconColor,
  children,
  className,
  ...rest
}: ListGroupProps) {
  const nameId = useId();
  return (
    <div {...rest} className={cx("gt-list", className)}>
      <div className="gt-group">
        <span id={nameId} className="gt-group-name">
          <Icon
            name={icon}
            size={12}
            color={iconColor || (icon === "project" ? "var(--scope-project)" : undefined)}
          />
          {name}
        </span>
        {count != null ? <span className="gt-group-count">{count}</span> : null}
        <span className="gt-group-rule" />
      </div>
      <div className="gt-list-rows" role="listbox" aria-labelledby={nameId}>
        {children}
      </div>
    </div>
  );
}

interface ListRowOwn {
  icon?: IconName;
  iconTone?: Tone;
  tag?: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  trail?: ReactNode;
  trailTone?: Tone;
  selected?: boolean;
}
export type ListRowProps = ListRowOwn & Omit<HTMLAttributes<HTMLDivElement>, keyof ListRowOwn>;

/** One line per item, never a paragraph. Belongs in a `ListGroup`; Enter and Space select it like a click. */
export function ListRow({
  icon,
  iconTone,
  tag,
  title,
  meta,
  trail,
  trailTone,
  selected,
  className,
  ...rest
}: ListRowProps) {
  return (
    <div
      role="option"
      tabIndex={0}
      onKeyDown={rest.onClick ? activateOnKey : undefined}
      {...rest}
      className={cx("gt-row", className)}
      aria-selected={selected ? true : false}
    >
      {icon ? (
        <span className="gt-row-lead">
          <Icon name={icon} size={13} color={iconTone} />
        </span>
      ) : null}
      {tag ? (
        <span className="gt-row-tag">
          <Tag>{tag}</Tag>
        </span>
      ) : null}
      <span className="gt-row-title">{title}</span>
      {meta ? <span className="gt-row-meta">{meta}</span> : null}
      {trail ? (
        <span
          className="gt-row-trail"
          style={trailTone ? { color: toneColor(trailTone) } : undefined}
        >
          {trail}
        </span>
      ) : null}
    </div>
  );
}

interface ListStateOwn {
  kind?: "loading" | "empty" | "error" | "unreadable";
  thing?: string;
  title?: ReactNode;
  text?: ReactNode;
  /** The status the server answered with, for the error line. */
  status?: string;
  /** When it answered, for the error line. */
  time?: string;
  /** How many rows are unreadable. */
  count?: number;
  things?: string;
  /** Skeleton rows while loading. */
  rows?: number;
  onRetry?: () => void;
  retryLabel?: string;
  loadingLabel?: string;
}
export type ListStateProps = ListStateOwn &
  Omit<HTMLAttributes<HTMLDivElement>, keyof ListStateOwn>;

/**
 * The states every list draws. Could not load is never empty, and nobody is
 * blamed for a server failure.
 */
export function ListState({
  kind = "empty",
  thing = "This list",
  title,
  text,
  status,
  time,
  count,
  things = "items",
  rows = 3,
  onRetry,
  retryLabel = "Try again",
  loadingLabel = "Loading",
  className,
  ...rest
}: ListStateProps) {
  if (kind === "loading") {
    return (
      <div
        {...rest}
        className={cx("gt-state", className)}
        role="status"
        aria-busy="true"
        aria-label={loadingLabel}
      >
        {Array.from({ length: rows }).map((_, index) => (
          <span key={index} className="gt-skeleton" />
        ))}
      </div>
    );
  }
  if (kind === "error") {
    const answered =
      status !== undefined
        ? `The server answered ${status}${time !== undefined ? ` at ${time}` : ""}.`
        : undefined;
    return (
      <div {...rest} className={cx("gt-error", className)} role="alert">
        <Icon name="risk" size={14} color="failed" />
        <span className="gt-error-body">
          <span className="gt-empty-title">
            {title || `${thing} did not load, so this is not an empty list.`}
          </span>
          {text || answered ? <span className="gt-empty-text">{text || answered}</span> : null}
        </span>
        <Button variant="strong" size="sm" onClick={onRetry}>
          {retryLabel}
        </Button>
      </div>
    );
  }
  if (kind === "unreadable") {
    return (
      <div {...rest} className={cx("gt-empty", className)}>
        <Icon name="warning" size={14} color="paused" />
        <span className="gt-error-body">
          <span className="gt-empty-title">
            {title ||
              (count !== undefined
                ? `${count} ${things} this build cannot read.`
                : `Some ${things} this build cannot read.`)}
          </span>
          <span className="gt-empty-text">
            {text || "They still count in every total on this page."}
          </span>
        </span>
      </div>
    );
  }
  return (
    <div {...rest} className={cx("gt-empty", className)}>
      <Icon name="allows" size={14} color="working" />
      <span className="gt-empty-title">{title || "Nothing here yet."}</span>
      {text ? <span className="gt-empty-text">{text}</span> : null}
    </div>
  );
}
