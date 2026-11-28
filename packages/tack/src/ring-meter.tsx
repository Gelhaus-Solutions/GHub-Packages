"use client";

import type { CSSProperties, HTMLAttributes } from "react";
import { cx } from "./cx.js";
import { meterState } from "./meter-state.js";
import { toneColor, type Tone } from "./tone.js";
import { useCountUp } from "./use-count-up.js";
import { useReducedMotion } from "./use-reduced-motion.js";

interface RingMeterOwn {
  value: number;
  size?: "sm" | "hero";
  thresholds?: [number, number];
  ticks?: number[];
  color?: Tone;
  label?: string;
}

export type RingMeterProps = RingMeterOwn &
  Omit<HTMLAttributes<HTMLSpanElement>, keyof RingMeterOwn>;

function ringVars(circumference: number | string, offset: number): CSSProperties {
  return { "--gt-circ": circumference, "--gt-off": offset.toFixed(1) } as CSSProperties;
}

/** A percentage as a ring. The colour follows `meterState`; the arc fills over `duration-ring`. */
export function RingMeter({
  value,
  size = "sm",
  thresholds = [60, 80],
  ticks,
  color,
  label,
  className,
  style,
  ...rest
}: RingMeterProps) {
  const state = meterState(value, thresholds);
  const stroke = color ? toneColor(color) : `var(--meter-${state})`;
  const reduced = useReducedMotion();
  const animated = useCountUp(value, reduced);
  const shown = animated === value ? value : Math.round(animated);
  const accessibleName = label || `${value} percent`;

  if (size === "hero") {
    const circumference = 2 * Math.PI * 56;
    const offset = circumference * (1 - Math.min(100, value) / 100);
    const marks = ticks || [
      thresholds[0],
      Math.round((thresholds[0] + thresholds[1]) / 2),
      thresholds[1],
    ];
    return (
      <span
        {...rest}
        className={cx("gt-ring", "gt-ring-hero", `gt-ring-${state}`, className)}
        style={{ width: 132, height: 132, ...style }}
        role="img"
        aria-label={accessibleName}
      >
        <svg
          width="132"
          height="132"
          viewBox="0 0 132 132"
          style={ringVars(circumference.toFixed(1), offset)}
        >
          <circle
            cx="66"
            cy="66"
            r={56}
            fill="none"
            style={{ stroke: "var(--meter-track-hero)" }}
            strokeWidth="10"
          />
          {marks.map((mark) => (
            <circle
              key={mark}
              cx="66"
              cy="66"
              r={56}
              fill="none"
              style={{ stroke: "var(--meter-tick)" }}
              strokeWidth="10"
              strokeDasharray={`2.2 ${(circumference - 2.2).toFixed(1)}`}
              strokeDashoffset={(-((circumference * mark) / 100) + 1.1).toFixed(1)}
            />
          ))}
          <circle
            className="gt-ring-arc"
            cx="66"
            cy="66"
            r={56}
            fill="none"
            style={{ stroke }}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference.toFixed(1)}
            strokeDashoffset={offset.toFixed(1)}
          />
        </svg>
        <span className="gt-ring-num">
          {shown}
          <span className="gt-ring-pct">%</span>
        </span>
      </span>
    );
  }

  const circumference = 138.2;
  const offset = circumference * (1 - Math.min(100, value) / 100);
  return (
    <span
      {...rest}
      className={cx("gt-ring", `gt-ring-${state}`, className)}
      style={{ width: 34, height: 34, ...style }}
      role="img"
      aria-label={accessibleName}
    >
      <svg width="34" height="34" viewBox="0 0 54 54" style={ringVars(circumference, offset)}>
        <circle
          cx="27"
          cy="27"
          r={22}
          fill="none"
          style={{ stroke: "var(--meter-track)" }}
          strokeWidth="6"
        />
        <circle
          className="gt-ring-arc"
          cx="27"
          cy="27"
          r={22}
          fill="none"
          style={{ stroke }}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset.toFixed(1)}
        />
      </svg>
      <span className="gt-ring-num">{shown}</span>
    </span>
  );
}
