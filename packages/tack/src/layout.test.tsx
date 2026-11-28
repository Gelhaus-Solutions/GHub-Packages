import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  Banner,
  Card,
  Icon,
  KeyValues,
  PageHeader,
  RingMeter,
  SectionLabel,
  Stat,
  StatusDot,
  Tile,
} from "./index.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(node);

describe("SectionLabel", () => {
  it("is an overline, a hairline and an optional meta and link", () => {
    const markup = html(
      <SectionLabel meta="frozen first" link="All agents" href="/agents">
        Agents
      </SectionLabel>,
    );
    expect(markup).toContain('<span class="gt-section-label">Agents</span>');
    expect(markup).toContain('<span class="gt-section-meta">frozen first</span>');
    expect(markup).toContain("gt-section-rule");
    expect(markup).toContain('href="/agents"');
    expect(html(<SectionLabel>Plain</SectionLabel>)).not.toContain("<a");
  });
});

describe("PageHeader", () => {
  it("heads the page with an h1, a crumb, a subtitle and actions", () => {
    const markup = html(
      <PageHeader
        crumb="Memory"
        title="Needs a look"
        subtitle="Nothing here holds up an agent."
        actions={<button>Go</button>}
      />,
    );
    expect(markup).toContain('<h1 class="gt-header-title">Needs a look</h1>');
    expect(markup).toContain('<span class="gt-header-crumb">Memory</span>');
    expect(markup).toContain("Nothing here holds up an agent.");
    expect(markup).toContain("gt-header-actions");
  });

  it("leaves out what it was not given", () => {
    const markup = html(<PageHeader title="Home" />);
    expect(markup).not.toContain("gt-header-crumb");
    expect(markup).not.toContain("gt-header-sub");
    expect(markup).not.toContain("gt-header-actions");
  });
});

describe("Card", () => {
  it("is the summary card by default", () => {
    expect(html(<Card>x</Card>)).toBe('<div class="gt-card">x</div>');
  });

  it("names every treatment as a class", () => {
    const treatments = [
      "flat",
      "raised",
      "blocked-attention",
      "blocked-question",
      "blocked-paused",
      "crashed",
      "scratch",
      "hatched",
      "dashed",
    ] as const;
    for (const treatment of treatments) {
      expect(html(<Card treatment={treatment}>x</Card>), treatment).toContain(
        `gt-card gt-card-${treatment}`,
      );
    }
  });

  it("merges a class and passes attributes through", () => {
    const markup = html(
      <Card className="mine" data-testid="c">
        x
      </Card>,
    );
    expect(markup).toContain("gt-card mine");
    expect(markup).toContain('data-testid="c"');
  });
});

describe("KeyValues", () => {
  it("is a description list of 112 px keys, values and notes", () => {
    const markup = html(
      <KeyValues
        rows={[
          { k: "Branch", v: "main" },
          { k: "Image", v: "f0760e8", note: "set in gcontrol" },
        ]}
      />,
    );
    expect(markup).toContain("<dl");
    expect(markup.match(/<dt/g)).toHaveLength(2);
    expect(markup.match(/<dd/g)).toHaveLength(2);
    expect(markup).toContain("width:112px");
    expect(markup).toContain('<span class="gt-kv-note">set in gcontrol</span>');
  });

  it("takes a key width", () => {
    expect(html(<KeyValues rows={[{ k: "a", v: "b" }]} keyWidth={140} />)).toContain("width:140px");
  });
});

describe("Stat", () => {
  it("is a label, a number and a caption", () => {
    const markup = html(<Stat label="Needs you" value={14} caption="4 frozen" />);
    expect(markup).toContain('<span class="gt-stat-label">Needs you</span>');
    expect(markup).toContain('<span class="gt-stat-num">14</span>');
    expect(markup).toContain("4 frozen");
  });

  it("is a 26 px sans number at md, and has no caption without one", () => {
    expect(html(<Stat value="68.40" size="md" />)).toContain("gt-stat gt-stat-md");
    expect(html(<Stat value={3} />)).not.toContain("gt-stat-cap");
    expect(
      html(
        <Stat value={3}>
          <b>extra</b>
        </Stat>,
      ),
    ).toContain("gt-stat-cap");
  });
});

describe("Banner", () => {
  it("owns the top of the screen as an attention banner by default", () => {
    const markup = html(
      <Banner
        icon="restriction"
        title="Resource pressure is in force"
        text="No full builds"
        meta="until you revoke it, applied 14:08"
        action={<button>Revoke</button>}
      />,
    );
    expect(markup).toContain("gt-banner gt-banner-attention");
    expect(markup).toContain('role="status"');
    expect(markup).toContain("color:var(--status-attention)");
    expect(markup).toContain('<span class="gt-banner-title">Resource pressure is in force</span>');
    expect(markup).toContain("gt-banner-when");
    expect(markup).toContain("Revoke");
  });

  it("is neutral with a hollow dot as the lead", () => {
    const markup = html(
      <Banner
        tone="neutral"
        lead={<StatusDot tone="idle" hollow />}
        title="The runner is not connected."
      />,
    );
    expect(markup).toContain("gt-banner-neutral");
    expect(markup).toContain("gt-dot-hollow");
    expect(markup).not.toContain("<svg");
  });

  it("draws the info icon in idle on a neutral banner without a lead", () => {
    expect(html(<Banner tone="neutral" title="x" />)).toContain("color:var(--status-idle)");
  });
});

describe("Tile", () => {
  it("is a lead, a name, a qualifier and one line of state in its tone", () => {
    const markup = html(
      <Tile
        lead={<RingMeter value={44} />}
        title="infra"
        meta="gadvisory"
        text="waiting 14m for your decision"
        textTone="question"
        textIcon="decision"
      />,
    );
    expect(markup).toContain("gt-ring");
    expect(markup).toContain('<span class="gt-tile-name">infra</span>');
    expect(markup).toContain('<span class="gt-tile-project">gadvisory</span>');
    expect(markup).toContain("color:var(--status-question)");
    expect(markup).toContain("waiting 14m for your decision");
  });

  it("takes a line's tone, icon and treatment: a blocked tile", () => {
    const markup = html(
      <Tile
        title="auth"
        text="waiting 31m"
        textTone="attention"
        textIcon="approval"
        treatment="blocked-attention"
      />,
    );
    expect(markup).toContain("gt-tile gt-tile-blocked-attention");
    expect(markup).toContain("color:var(--status-attention)");
  });

  it("draws an icon as the lead and leaves out a line it has no text for", () => {
    const markup = html(<Tile lead={<Icon name="repository" color="secondary" />} title="web" />);
    expect(markup).toContain("<svg");
    expect(markup).not.toContain("gt-tile-now");
  });

  it("takes a component as the lead", () => {
    expect(html(<Tile lead={() => <i data-lead="" />} title="x" />)).toContain("data-lead");
  });
});
