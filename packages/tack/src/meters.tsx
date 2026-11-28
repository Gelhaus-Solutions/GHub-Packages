import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./cx.js";
import { toneColor, type Tone } from "./tone.js";

interface ProgressOwn {
  value: number;
  max: number;
  width?: number;
  label?: ReactNode;
  tone?: Tone;
}
export type ProgressProps = ProgressOwn & Omit<HTMLAttributes<HTMLSpanElement>, keyof ProgressOwn>;

/** A 44 by 4 bar and "4 of 7". The count is always written. */
export function Progress({
  value = 0,
  max = 1,
  width = 44,
  label,
  tone = "working",
  className,
  ...rest
}: ProgressProps) {
  const percent = max ? Math.max(0, Math.min(1, value / max)) * 100 : 0;
  const text = `${value} of ${max}`;
  return (
    <span
      {...rest}
      className={cx("gt-progress", className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={typeof label === "string" ? label : text}
    >
      <span className="gt-progress-track" style={{ width }}>
        <span
          className="gt-progress-fill"
          style={{ width: `${percent}%`, background: toneColor(tone) }}
        />
      </span>
      <span className="gt-progress-label">{label ?? text}</span>
    </span>
  );
}

export interface StatusBarSegment {
  value: number;
  tone: Tone;
  label: string;
}

interface StatusBarOwn {
  segments: StatusBarSegment[];
  legend?: boolean;
}
export type StatusBarProps = StatusBarOwn &
  Omit<HTMLAttributes<HTMLDivElement>, keyof StatusBarOwn>;

/** A distribution bar with a legend that repeats each count in words. */
export function StatusBar({ segments = [], legend = true, className, ...rest }: StatusBarProps) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0) || 1;
  const summary = segments.map((segment) => `${segment.value} ${segment.label}`).join(", ");
  return (
    <div {...rest} className={cx("gt-sbar", className)}>
      <div
        className="gt-sbar-track"
        role={legend ? undefined : "img"}
        aria-label={legend ? undefined : summary}
        aria-hidden={legend ? true : undefined}
      >
        {segments.map((segment, index) => (
          <span
            key={index}
            className="gt-sbar-seg"
            style={{ flex: segment.value / total, background: toneColor(segment.tone) }}
          />
        ))}
      </div>
      {legend ? (
        <div className="gt-sbar-legend">
          {segments.map((segment, index) => (
            <span key={index} className="gt-sbar-item">
              <span className="gt-sbar-sq" style={{ background: toneColor(segment.tone) }} />
              {segment.value} {segment.label}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export interface MeterSegment {
  label: ReactNode;
  value: ReactNode;
  tone: Tone;
  pct?: number;
}

interface MeterCardOwn {
  title: ReactNode;
  total?: ReactNode;
  segments?: MeterSegment[];
  /** `false` hides the bar when there is no limit to measure against. */
  bar?: boolean;
  /** What the total does and does not do, such as "It warns, it never stops anything." */
  note?: ReactNode;
}
export type MeterCardProps = MeterCardOwn &
  Omit<HTMLAttributes<HTMLDivElement>, keyof MeterCardOwn>;

/** A small total split into parts, for the rail footer or a side column. */
export function MeterCard({
  title,
  total,
  segments = [],
  bar = true,
  note,
  className,
  ...rest
}: MeterCardProps) {
  return (
    <div {...rest} className={cx("gt-spend", className)}>
      <div className="gt-spend-head">
        <span className="gt-spend-title">{title}</span>
        {total != null ? <span className="gt-spend-total">{total}</span> : null}
      </div>
      {bar ? (
        <span className="gt-spend-bar" aria-hidden="true">
          {segments.map((segment, index) => (
            <span
              key={index}
              style={{ width: `${segment.pct || 0}%`, background: toneColor(segment.tone) }}
            />
          ))}
        </span>
      ) : null}
      <div className="gt-spend-rows">
        {segments.map((segment, index) => (
          <div key={index} className="gt-spend-row">
            <span className="gt-spend-sq" style={{ background: toneColor(segment.tone) }} />
            {segment.label}
            <b>{segment.value}</b>
          </div>
        ))}
      </div>
      {note ? <span className="gt-spend-note">{note}</span> : null}
    </div>
  );
}
