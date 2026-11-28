/**
 * The colour half of the accessibility bar, as a test. It reads the shipped
 * token file, so a palette edit that breaks a ratio the README names breaks
 * this. Contrast figures in the system are measured against `surface-2`.
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

interface Srgb {
  r: number;
  g: number;
  b: number;
}
interface Parsed extends Srgb {
  alpha: number;
}

const WCAG_AA = { TEXT: 4.5, NON_TEXT: 3 } as const;

function parseColour(value: string): Parsed | undefined {
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex !== null) {
    const n = parseInt(hex[1] as string, 16);
    return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255, alpha: 1 };
  }
  const rgba = /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)$/.exec(value);
  if (rgba !== null) {
    return {
      r: Number(rgba[1]) / 255,
      g: Number(rgba[2]) / 255,
      b: Number(rgba[3]) / 255,
      alpha: Number(rgba[4]),
    };
  }
  return undefined;
}

function linearise(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
}

/** A translucent colour over an opaque one, composited on the encoded values as a browser does. */
function over(foreground: Parsed, background: Srgb): Srgb {
  const mix = (a: number, b: number): number => a * foreground.alpha + b * (1 - foreground.alpha);
  return {
    r: mix(foreground.r, background.r),
    g: mix(foreground.g, background.g),
    b: mix(foreground.b, background.b),
  };
}

function luminance(colour: Srgb): number {
  return 0.2126 * linearise(colour.r) + 0.7152 * linearise(colour.g) + 0.0722 * linearise(colour.b);
}

function contrastRatio(a: Srgb, b: Srgb): number {
  const first = luminance(a);
  const second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

function resolveToken(
  tokens: Readonly<Record<string, string>>,
  name: string,
  on: Srgb,
  seen: ReadonlySet<string> = new Set(),
): Srgb | undefined {
  if (seen.has(name)) return undefined;
  const raw = tokens[name];
  if (raw === undefined) return undefined;
  const reference = /^var\(\s*(--[\w-]+)\s*\)$/.exec(raw.trim());
  if (reference !== null)
    return resolveToken(tokens, reference[1] as string, on, new Set([...seen, name]));
  const parsed = parseColour(raw.trim());
  return parsed === undefined ? undefined : over(parsed, on);
}

const TOKENS = join(dirname(fileURLToPath(import.meta.url)), "..", "styles", "tokens.css");
const css = readFileSync(TOKENS, "utf8").replace(/\/\*[\s\S]*?\*\//gu, "");
const tokens: Record<string, string> = {};
for (const match of css.matchAll(/^\s*(--[\w-]+)\s*:\s*([^;]+);/gmu)) {
  tokens[match[1] as string] = (match[2] as string).trim();
}

const BLACK: Srgb = { r: 0, g: 0, b: 0 };

function ground(name: string): Srgb {
  const resolved = resolveToken(tokens, name, BLACK);
  if (resolved === undefined) throw new Error(`the token file defines no ${name}`);
  return resolved;
}

function ratio(foreground: string, on: string): number {
  const background = ground(on);
  const colour = resolveToken(tokens, foreground, background);
  if (colour === undefined) throw new Error(`the token file defines no ${foreground}`);
  return contrastRatio(colour, background);
}

const GROUNDS = [
  "--bg-sunken",
  "--bg-base",
  "--bg-rail",
  "--bg-band",
  "--bg-panel",
  "--surface-1",
  "--surface-2",
  "--surface-3",
];

describe("the token file", () => {
  it("was found and read, so a green test is not an empty one", () => {
    expect(Object.keys(tokens).length).toBeGreaterThan(120);
    expect(tokens["--bg-base"]).toBe("#0a0b0e");
    expect(tokens["--on-primary"]).toBe("var(--bg-base)");
  });
});

describe("text", () => {
  it("clears 4.5:1 for primary, emphasis, secondary and tertiary on every ground tertiary is approved on", () => {
    for (const on of GROUNDS) {
      for (const text of [
        "--text-primary",
        "--text-emphasis",
        "--text-secondary",
        "--text-tertiary",
      ]) {
        expect(ratio(text, on), `${text} on ${on}`).toBeGreaterThanOrEqual(WCAG_AA.TEXT);
      }
    }
  });

  it("uses text-secondary on surface-4, where text-tertiary falls under 4.5:1", () => {
    expect(ratio("--text-secondary", "--surface-4")).toBeGreaterThanOrEqual(7.1);
    expect(ratio("--text-tertiary", "--surface-4")).toBeLessThan(WCAG_AA.TEXT);
  });

  it("keeps the figures the token notes quote, measured on surface-2", () => {
    const quoted: Array<[string, number]> = [
      ["--text-primary", 16.3],
      ["--text-emphasis", 14.6],
      ["--text-secondary", 8.7],
      ["--text-tertiary", 5.1],
      ["--text-disabled", 3.0],
      ["--accent", 7.1],
      ["--accent-bright", 9.2],
      ["--status-working", 9.2],
      ["--status-attention", 10.0],
      ["--status-question", 7.1],
      ["--status-failed", 7.0],
      ["--status-idle", 5.8],
      ["--status-paused", 6.9],
    ];
    for (const [token, figure] of quoted) {
      expect(Math.abs(ratio(token, "--surface-2") - figure), token).toBeLessThanOrEqual(0.08);
    }
  });

  it("puts text-banner on bg-banner at 10:1 and the attention title above 4.5:1", () => {
    expect(Math.abs(ratio("--text-banner", "--bg-banner") - 10)).toBeLessThanOrEqual(0.08);
    expect(ratio("--status-attention", "--bg-banner")).toBeGreaterThanOrEqual(WCAG_AA.TEXT);
  });

  it("clears 4.5:1 for secondary text on the blocked and banner grounds", () => {
    for (const on of ["--bg-blocked-attention", "--bg-blocked-question", "--bg-banner"]) {
      expect(ratio("--text-secondary", on), on).toBeGreaterThanOrEqual(WCAG_AA.TEXT);
    }
  });
});

describe("status colours", () => {
  const TONES: Array<[string, string]> = [
    ["working", "--status-working"],
    ["attention", "--status-attention"],
    ["question", "--status-question"],
    ["failed", "--status-failed"],
    ["paused", "--status-paused"],
    ["accent", "--accent"],
    ["accent", "--accent-bright"],
  ];

  it("clears 4.5:1 as text on its own tint, over every ground it is drawn on", () => {
    for (const [tone, text] of TONES) {
      for (const on of ["--bg-base", "--surface-1", "--surface-2", "--surface-3"]) {
        const wash = over(parseColour(tokens[`--${tone}-tint`] as string) as Parsed, ground(on));
        const colour = resolveToken(tokens, text, wash) as Srgb;
        expect(
          contrastRatio(colour, wash),
          `${text} on ${tone}-tint over ${on}`,
        ).toBeGreaterThanOrEqual(WCAG_AA.TEXT);
      }
    }
  });

  it("clears 4.5:1 for the on-primary label on every filled button", () => {
    for (const fill of ["--text-primary", "--status-attention", "--status-question", "--accent"]) {
      expect(ratio("--on-primary", fill), fill).toBeGreaterThanOrEqual(WCAG_AA.TEXT);
    }
  });

  it("clears 3:1 for the scope and meter colours drawn as graphics on surface-2 and surface-4", () => {
    const graphics = [
      "--scope-organization",
      "--scope-project",
      "--scope-agent",
      "--scope-channel",
      "--scope-you",
      "--scope-repository",
      "--scope-role",
      "--scope-collection",
      "--scope-task",
      "--meter-ok",
      "--meter-warn",
      "--meter-critical",
    ];
    for (const colour of graphics) {
      for (const on of ["--surface-2", "--surface-4"]) {
        expect(ratio(colour, on), `${colour} on ${on}`).toBeGreaterThanOrEqual(WCAG_AA.NON_TEXT);
      }
    }
  });
});

describe("focus and the mark", () => {
  it("draws the focus ring in an accent that clears 5.8:1 on every ground", () => {
    for (const on of [
      ...GROUNDS,
      "--surface-4",
      "--bg-banner",
      "--bg-blocked-attention",
      "--bg-blocked-question",
    ]) {
      expect(Math.round(ratio("--accent", on) * 10) / 10, on).toBeGreaterThanOrEqual(5.8);
    }
  });

  it("keeps the G of the mark legible on the hexagon, where white manages 2.5:1", () => {
    expect(ratio("--surface-4", "--accent")).toBeGreaterThanOrEqual(5.7);
    const white = contrastRatio({ r: 1, g: 1, b: 1 }, ground("--accent"));
    expect(Math.abs(white - 2.5)).toBeLessThanOrEqual(0.05);
  });
});
