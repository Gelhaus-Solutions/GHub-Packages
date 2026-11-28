import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as tack from "./index.js";

const HERE = dirname(fileURLToPath(import.meta.url));

describe("the package root", () => {
  it("exports every component of the design system, as a named export", () => {
    const components = [
      "Address",
      "AnswerOptions",
      "Banner",
      "Button",
      "Card",
      "Checkbox",
      "ConnectionStatus",
      "CountPill",
      "Dropdown",
      "FoldedRow",
      "Icon",
      "InboxItem",
      "Kbd",
      "KeyValues",
      "ListGroup",
      "ListRow",
      "ListState",
      "Lockup",
      "Menu",
      "MeterCard",
      "NoteField",
      "PageHeader",
      "Pill",
      "Progress",
      "Rail",
      "RefChip",
      "RingMeter",
      "SaveBar",
      "SearchField",
      "SectionLabel",
      "SegmentedControl",
      "SettingRow",
      "Sheet",
      "SourceChip",
      "Stat",
      "StatusBar",
      "StatusChip",
      "StatusDot",
      "StepBar",
      "TabBar",
      "Tabs",
      "Tag",
      "Tile",
      "Toggle",
    ];
    const missing = components.filter((name) => !(name in tack));
    expect(missing).toEqual([]);
    expect(components).toHaveLength(44);
  });

  it("exports the data and helpers that go with them", () => {
    for (const name of ["iconNames", "meterState", "scopes", "statusPresets", "toneColor"]) {
      expect(name in tack, name).toBe(true);
    }
  });

  it("has no default export", () => {
    expect("default" in tack).toBe(false);
  });
});

describe("the client boundary", () => {
  const files = readdirSync(HERE).filter(
    (file) => /\.tsx?$/u.test(file) && !/\.test\./u.test(file),
  );
  const STATE =
    /\b(useState|useEffect|useLayoutEffect|useReducer|useRef|useImperativeHandle|useControllable|useReducedMotion|useCountUp)\b/u;
  const DIRECTIVE = /^"use client";/u;

  /** The module's code, without its imports and comments, which may name a hook without calling it. */
  function code(file: string): string {
    return readFileSync(join(HERE, file), "utf8")
      .replace(/\/\*[\s\S]*?\*\//gu, "")
      .replace(/^\s*\/\/.*$/gmu, "")
      .replace(/^import[^;]*;/gmu, "");
  }
  const marked = (file: string): boolean => DIRECTIVE.test(readFileSync(join(HERE, file), "utf8"));

  it("marks every module that holds state or runs effects, so a server component can import the package", () => {
    expect(files.filter((file) => STATE.test(code(file)) && !marked(file))).toEqual([]);
  });

  it("marks no module that has neither", () => {
    expect(
      files.filter((file) => marked(file) && !STATE.test(code(file).replace(DIRECTIVE, ""))),
    ).toEqual([]);
  });

  it("attaches no handler of its own in a module a server component renders", () => {
    // A function cannot cross from a server component to the browser, so these modules take a
    // handler from the caller or attach none: never an inline closure or a module function.
    const own = /\bon[A-Z]\w*=\{\s*(?:\(|\w+\s*=>|activateOnKey)/u;
    expect(files.filter((file) => !marked(file) && own.test(code(file)))).toEqual([]);
  });

  it("keeps the helpers a server component calls out of the client modules", () => {
    for (const file of ["meter-state.ts", "status.tsx", "address.tsx", "icon.tsx", "tone.ts"]) {
      expect(marked(file), file).toBe(false);
    }
  });
});
