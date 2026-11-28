import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  ConnectionStatus,
  CountPill,
  Pill,
  StatusChip,
  StatusDot,
  Tag,
  statusPresets,
  type StatusPreset,
} from "./index.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(node);

describe("StatusChip", () => {
  it("looks a family preset up: a colour, an icon and a word together", () => {
    const markup = html(<StatusChip status="needs-approval" />);
    expect(markup).toContain("Needs approval");
    expect(markup).toContain("color:var(--status-attention)");
    expect(markup).toContain("rgba(245,184,61,.16)");
    expect(markup).toContain("rgba(245,184,61,.46)");
    expect(markup).toContain("border-style:solid");
    expect(markup).toContain("<svg");
  });

  it("draws a pulsing dot for a running status, and no icon", () => {
    const markup = html(<StatusChip status="running" />);
    expect(markup).toContain("Running");
    expect(markup).toContain("gt-dot");
    expect(markup.match(/<span><\/span>/g)).toHaveLength(2);
    expect(markup).not.toContain("<svg");
  });

  it("draws a dashed border for archived", () => {
    const markup = html(<StatusChip status="archived" />);
    expect(markup).toContain("border-style:dashed");
    expect(markup).toContain("rgba(153,162,181,.36)");
  });

  it("takes an app's own vocabulary as presets", () => {
    const presets = {
      "awaiting-answer": {
        tone: "question",
        icon: "awaiting-answer",
        label: "Awaiting answer",
        fill: ".14",
        line: ".44",
      },
    } satisfies Record<string, StatusPreset>;
    const markup = html(<StatusChip status="awaiting-answer" presets={presets} />);
    expect(markup).toContain("Awaiting answer");
    expect(markup).toContain("color:var(--status-question)");
    expect(markup).toContain("rgba(192,139,255,.14)");
  });

  it("takes the parts directly", () => {
    const markup = html(<StatusChip tone="accent" icon="arrow-right" label="Syncing" />);
    expect(markup).toContain("Syncing");
    expect(markup).toContain("color:var(--accent)");
    expect(markup).toContain("rgba(122,162,247,.12)");
  });

  it("lets the parts override the preset, and children override the label", () => {
    const markup = html(
      <StatusChip status="idle" tone="working" label="Quiet">
        Waiting
      </StatusChip>,
    );
    expect(markup).toContain("color:var(--status-working)");
    expect(markup).toContain("Waiting");
    expect(markup).not.toContain("Quiet");
  });

  it("is the row size at sm, with an 11 px icon", () => {
    const markup = html(<StatusChip status="done" size="sm" />);
    expect(markup).toContain("gt-status-sm");
    expect(markup).toContain('width="11"');
  });

  it("shows the raw name of a status it does not know", () => {
    expect(html(<StatusChip status="mystery" />)).toContain("mystery");
  });

  it("gives every family preset its word, and never maps offline to failed", () => {
    for (const [key, preset] of Object.entries(statusPresets)) {
      expect(html(<StatusChip status={key} />), key).toContain(preset.label);
    }
    expect(Object.keys(statusPresets)).toHaveLength(11);
    expect(statusPresets.offline?.tone).not.toBe("failed");
  });
});

describe("StatusDot and ConnectionStatus", () => {
  it("pulses with a second span, and is hidden from assistive technology", () => {
    const markup = html(<StatusDot tone="working" pulse />);
    expect(markup).toContain('aria-hidden="true"');
    expect(markup).toContain("color:var(--status-working)");
    expect(markup.match(/<span><\/span>/g)).toHaveLength(2);
  });

  it("never pulses while hollow", () => {
    const markup = html(<StatusDot tone="idle" hollow pulse />);
    expect(markup).toContain("gt-dot-hollow");
    expect(markup.match(/<span><\/span>/g)).toHaveLength(1);
  });

  it("is smaller at sm", () => {
    expect(html(<StatusDot size="sm" />)).toContain("gt-dot-sm");
  });

  it("shows a connection with a pulsing working dot and its label", () => {
    const markup = html(<ConnectionStatus label="runner, 12 of 12 slots" />);
    expect(markup).toContain("gt-runner");
    expect(markup).toContain("runner, 12 of 12 slots");
    expect(markup).toContain("color:var(--status-working)");
    expect(markup).toContain('role="status"');
  });

  it("shows no connection as a hollow idle dot, never red", () => {
    const markup = html(<ConnectionStatus connected={false} />);
    expect(markup).toContain("gt-runner-off");
    expect(markup).toContain("not connected");
    expect(markup).toContain("gt-dot-hollow");
    expect(markup).toContain("color:var(--status-idle)");
    expect(markup).not.toContain("failed");
    expect(html(<ConnectionStatus connected={false} offLabel="runner asleep" />)).toContain(
      "runner asleep",
    );
  });
});

describe("Tag, Pill and CountPill", () => {
  it("sets a tag in mono, with an optional icon", () => {
    expect(html(<Tag>needs_human</Tag>)).toBe('<span class="gt-tag">needs_human</span>');
    expect(html(<Tag icon="file">pnpm build</Tag>)).toContain('width="10"');
  });

  it("names a pill's tone as a class, and dashes the quiet count", () => {
    expect(html(<Pill>from Organization</Pill>)).toContain('class="gt-pill"');
    for (const tone of [
      "accent",
      "working",
      "attention",
      "question",
      "failed",
      "paused",
    ] as const) {
      expect(html(<Pill tone={tone}>x</Pill>)).toContain(`gt-pill-${tone}`);
    }
    expect(html(<Pill dashed>27 quiet</Pill>)).toContain("gt-pill-dashed");
    expect(html(<Pill icon="check">Done</Pill>)).toContain('width="11"');
  });

  it("is a plain bordered count by default, and tones the one that matters", () => {
    expect(html(<CountPill>14</CountPill>)).toBe('<span class="gt-count">14</span>');
    for (const tone of ["inverse", "question", "attention"] as const) {
      expect(html(<CountPill tone={tone}>3</CountPill>)).toContain(`gt-count-${tone}`);
    }
  });
});
