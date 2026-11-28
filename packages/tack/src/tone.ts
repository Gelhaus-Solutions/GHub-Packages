/**
 * A meaning colour: a status hue, the accent or a text colour. A CSS
 * `var(...)` string is taken as it is, which is how a scope colour is passed.
 */
export type Tone =
  | "working"
  | "attention"
  | "question"
  | "failed"
  | "idle"
  | "paused"
  | "accent"
  | "bright"
  | "secondary"
  | "tertiary"
  | "primary"
  | (string & {});

const TONE_VARS: Readonly<Record<string, string>> = {
  working: "--status-working",
  attention: "--status-attention",
  question: "--status-question",
  failed: "--status-failed",
  idle: "--status-idle",
  paused: "--status-paused",
  accent: "--accent",
  bright: "--accent-bright",
  secondary: "--text-secondary",
  tertiary: "--text-tertiary",
  primary: "--text-primary",
};

/** The CSS colour for a tone. An unknown name reads as `text-secondary`. */
export function toneColor(tone: Tone | undefined): string {
  if (tone !== undefined && tone.startsWith("var(")) return tone;
  return `var(${(tone !== undefined && TONE_VARS[tone]) || "--text-secondary"})`;
}
