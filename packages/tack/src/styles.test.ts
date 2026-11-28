import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const read = (...parts: string[]): string => readFileSync(join(ROOT, ...parts), "utf8");
const strip = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//gu, "");

const tokens = strip(read("styles", "tokens.css"));
const components = strip(read("styles", "components.css"));
const base = strip(read("styles", "base.css"));
const pkg = JSON.parse(read("package.json")) as {
  exports: Record<string, unknown>;
  files: string[];
  sideEffects: string[];
};

const defined = new Set(
  [...tokens.matchAll(/^\s*(--[\w-]+)\s*:/gmu)].map((match) => match[1] as string),
);

describe("the stylesheets", () => {
  it("read only tokens the token file defines", () => {
    const used = [...(components + base).matchAll(/var\(\s*(--[\w-]+)/gu)].map(
      (match) => match[1] as string,
    );
    // Set inline by the ring meter, which owns them.
    const inline = new Set(["--gt-circ", "--gt-off"]);
    const missing = [...new Set(used)].filter((name) => !defined.has(name) && !inline.has(name));
    expect(missing).toEqual([]);
  });

  it("define every class the components name", () => {
    const sources = readdirSync(HERE)
      .filter((file) => /\.tsx$/u.test(file) && !/\.test\./u.test(file))
      .map((file) => readFileSync(join(HERE, file), "utf8"))
      .join("\n");
    const named = [
      ...new Set(
        [...sources.matchAll(/["'`](gt-[a-z0-9-]+)/gu)].map((match) => match[1] as string),
      ),
    ].filter((name) => !name.endsWith("-"));
    const missing = named.filter(
      (name) => !new RegExp(`\\.${name}(?![\\w-])`, "u").test(components),
    );
    expect(missing).toEqual([]);
  });

  it("define the classes built from a variant name", () => {
    const variants = [
      ...[
        "primary",
        "strong",
        "danger",
        "attention",
        "question",
        "link",
        "sm",
        "phone",
        "block",
      ].map((v) => `gt-btn-${v}`),
      ...["accent", "working", "attention", "question", "failed", "paused", "dashed"].map(
        (v) => `gt-pill-${v}`,
      ),
      ...["inverse", "question", "attention"].map((v) => `gt-count-${v}`),
      ...[
        "flat",
        "raised",
        "blocked-attention",
        "blocked-question",
        "blocked-paused",
        "crashed",
        "scratch",
        "hatched",
        "dashed",
      ].map((v) => `gt-card-${v}`),
      ...[
        "blocked-attention",
        "blocked-question",
        "blocked-paused",
        "crashed",
        "scratch",
        "dashed",
      ].map((v) => `gt-tile-${v}`),
      ...["attention", "neutral"].map((v) => `gt-banner-${v}`),
      ...["warn", "critical", "hero"].map((v) => `gt-ring-${v}`),
    ];
    const missing = variants.filter(
      (name) => !new RegExp(`\\.${name}(?![\\w-])`, "u").test(components),
    );
    // `gt-ring-ok` has no rule of its own: ok is the default colour.
    expect(missing).toEqual([]);
  });

  it("stop every looping animation under prefers-reduced-motion", () => {
    const start = components.indexOf("@media (prefers-reduced-motion: reduce)");
    expect(start).toBeGreaterThan(0);
    let depth = 0;
    let end = start;
    for (let at = components.indexOf("{", start); at < components.length; at++) {
      if (components[at] === "{") depth += 1;
      if (components[at] === "}") depth -= 1;
      if (depth === 0) {
        end = at;
        break;
      }
    }
    const reduced = components.slice(start, end);
    const outside = components.slice(0, start);
    const animated = [...outside.matchAll(/([^{}]+)\{([^{}]*\banimation\s*:[^{}]*)\}/gu)]
      .filter((match) => !/@keyframes/u.test(match[1] as string))
      .flatMap((match) =>
        (match[1] as string).split(",").map((selector) => selector.trim().replace(/\s+/gu, " ")),
      );
    expect(animated.length).toBeGreaterThan(5);
    const normalised = reduced.replace(/\s+/gu, " ");
    const loose = animated.filter((selector) => !normalised.includes(selector));
    expect(loose).toEqual([]);
  });

  it("ship the fonts the stylesheet names, as files in the package", () => {
    const fonts = strip(read("styles", "fonts.css"));
    const files = [...fonts.matchAll(/url\("\.\/(fonts\/[^"]+\.woff2)"\)/gu)].map(
      (match) => match[1] as string,
    );
    expect(files.sort()).toEqual([
      "fonts/InstrumentSans-Italic-Variable.woff2",
      "fonts/InstrumentSans-Variable.woff2",
      "fonts/JetBrainsMono-Variable.woff2",
    ]);
    for (const file of files) expect(existsSync(join(ROOT, "styles", file)), file).toBe(true);
    expect(fonts).toContain('font-family: "Instrument Sans"');
    expect(fonts).toContain('font-family: "JetBrains Mono"');
  });
});

describe("the package", () => {
  it("exports the two stylesheets, and every file it points at exists", () => {
    expect(pkg.exports["./styles.css"]).toBe("./styles/styles.css");
    expect(pkg.exports["./tokens.css"]).toBe("./styles/tokens.css");
    for (const target of ["styles/styles.css", "styles/tokens.css"])
      expect(existsSync(join(ROOT, target))).toBe(true);
  });

  it("imports every part from styles.css and ships the styles folder", () => {
    const imports = [...read("styles", "styles.css").matchAll(/@import "\.\/([^"]+)"/gu)].map(
      (match) => match[1],
    );
    expect(imports).toEqual(["tokens.css", "fonts.css", "base.css", "components.css"]);
    expect(pkg.files).toContain("styles");
    expect(pkg.sideEffects).toContain("*.css");
  });
});
