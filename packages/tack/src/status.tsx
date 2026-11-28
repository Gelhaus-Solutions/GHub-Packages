import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./cx.js";
import { Icon, type IconName } from "./icon.js";
import { toneColor, type Tone } from "./tone.js";

/** One status: a tone, an icon (or a pulsing dot) and a word. */
export interface StatusPreset {
  tone: Tone;
  label: string;
  icon?: IconName;
  pulse?: boolean;
  dashed?: boolean;
  fill?: string;
  line?: string;
}

/** The family status presets. An app with its own words passes its own to `StatusChip`. */
export const statusPresets: Record<string, StatusPreset> = {
  running: { tone: "working", pulse: true, label: "Running" },
  done: { tone: "working", icon: "completed", label: "Done", fill: ".10", line: ".36" },
  "needs-approval": {
    tone: "attention",
    icon: "approval",
    label: "Needs approval",
    fill: ".16",
    line: ".46",
  },
  "needs-answer": {
    tone: "question",
    icon: "awaiting-answer",
    label: "Needs an answer",
    fill: ".14",
    line: ".44",
  },
  warning: { tone: "attention", icon: "warning", label: "Warning", fill: ".10", line: ".30" },
  "in-progress": {
    tone: "accent",
    icon: "arrow-right",
    label: "In progress",
    fill: ".14",
    line: ".40",
  },
  idle: { tone: "idle", icon: "idle", label: "Idle" },
  paused: { tone: "paused", icon: "paused", label: "Paused" },
  failed: { tone: "failed", icon: "crashed", label: "Failed", fill: ".14", line: ".44" },
  offline: { tone: "paused", icon: "unreachable", label: "Offline", line: ".26" },
  archived: { tone: "paused", icon: "retired", label: "Archived", dashed: true },
};

const RGB: Readonly<Record<string, string>> = {
  working: "52,211,153",
  attention: "245,184,61",
  question: "192,139,255",
  failed: "255,122,122",
  idle: "139,148,168",
  paused: "153,162,181",
  accent: "122,162,247",
};

/** Fill and border alpha per tone when a preset names neither. */
const ALPHA: Readonly<Record<string, readonly [string, string]>> = {
  working: [".10", ".30"],
  attention: [".12", ".40"],
  question: [".12", ".40"],
  failed: [".12", ".44"],
  idle: [".09", ".26"],
  paused: [".08", ".24"],
  accent: [".12", ".40"],
};

interface StatusChipOwn extends Partial<StatusPreset> {
  /** A key of `presets`, or of the family presets when `presets` is not given. */
  status?: string;
  presets?: Record<string, StatusPreset>;
  size?: "md" | "sm";
  children?: ReactNode;
}

export type StatusChipProps = StatusChipOwn &
  Omit<HTMLAttributes<HTMLSpanElement>, keyof StatusChipOwn>;

/** A status as a colour, an icon and a word together. Looks `status` up in `presets`, or takes the parts directly. */
export function StatusChip({
  status,
  presets,
  tone,
  icon,
  label,
  pulse,
  dashed,
  fill,
  line,
  size = "md",
  children,
  className,
  style,
  ...rest
}: StatusChipProps) {
  const preset: Partial<StatusPreset> =
    (status !== undefined && (presets ?? statusPresets)[status]) || {};
  const resolvedTone = tone || preset.tone || "idle";
  const resolvedIcon = icon !== undefined ? icon : preset.icon;
  const resolvedPulse = pulse !== undefined ? pulse : preset.pulse;
  const resolvedDashed = dashed !== undefined ? dashed : preset.dashed;
  const rgb = RGB[resolvedTone] ?? (RGB.idle as string);
  const alpha = ALPHA[resolvedTone] ?? (ALPHA.idle as readonly [string, string]);
  const small = size === "sm";
  return (
    <span
      {...rest}
      className={cx("gt-status", small && "gt-status-sm", className)}
      style={{
        color: toneColor(resolvedTone),
        background: `rgba(${rgb},${fill || preset.fill || alpha[0]})`,
        borderColor: `rgba(${rgb},${line || preset.line || (resolvedDashed ? ".36" : alpha[1])})`,
        borderStyle: resolvedDashed ? "dashed" : "solid",
        ...style,
      }}
    >
      {resolvedPulse ? (
        <StatusDot size={small ? "sm" : "md"} pulse />
      ) : resolvedIcon ? (
        <Icon
          name={resolvedIcon}
          size={small ? 11 : 12}
          strokeWidth={
            resolvedIcon === "completed" || resolvedIcon === "retired"
              ? 2
              : resolvedIcon === "winding-down"
                ? 1.9
                : 1.7
          }
        />
      ) : null}
      {children || label || preset.label || status}
    </span>
  );
}

interface StatusDotOwn {
  tone?: Tone;
  pulse?: boolean;
  hollow?: boolean;
  size?: "md" | "sm";
}

export type StatusDotProps = StatusDotOwn &
  Omit<HTMLAttributes<HTMLSpanElement>, keyof StatusDotOwn>;

/** A 7 px dot. Pulse only while something is in flight; hollow when disconnected. */
export function StatusDot({
  tone,
  pulse = false,
  hollow = false,
  size = "md",
  className,
  style,
  ...rest
}: StatusDotProps) {
  return (
    <span
      {...rest}
      className={cx("gt-dot", size === "sm" && "gt-dot-sm", hollow && "gt-dot-hollow", className)}
      style={tone ? { color: toneColor(tone), ...style } : style}
      aria-hidden="true"
    >
      <span />
      {pulse && !hollow ? <span /> : null}
    </span>
  );
}

interface ConnectionStatusOwn {
  connected?: boolean;
  label?: ReactNode;
  offLabel?: ReactNode;
}

export type ConnectionStatusProps = ConnectionStatusOwn &
  Omit<HTMLAttributes<HTMLSpanElement>, keyof ConnectionStatusOwn>;

/** A live connection line. Disconnected is a hollow idle dot, never red: nothing failed. */
export function ConnectionStatus({
  connected = true,
  label = "connected",
  offLabel = "not connected",
  className,
  ...rest
}: ConnectionStatusProps) {
  return connected ? (
    <span {...rest} role="status" className={cx("gt-runner", className)}>
      <StatusDot tone="working" pulse />
      {label}
    </span>
  ) : (
    <span {...rest} role="status" className={cx("gt-runner", "gt-runner-off", className)}>
      <StatusDot tone="idle" hollow />
      {offLabel}
    </span>
  );
}
