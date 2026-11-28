import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  Address,
  MeterCard,
  Progress,
  RefChip,
  RingMeter,
  StatusBar,
  meterState,
  scopes,
} from "./index.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(node);

describe("meterState", () => {
  it("is ok below the first threshold, warn from it, critical from the second", () => {
    expect(meterState(0)).toBe("ok");
    expect(meterState(59)).toBe("ok");
    expect(meterState(60)).toBe("warn");
    expect(meterState(79)).toBe("warn");
    expect(meterState(80)).toBe("critical");
    expect(meterState(100)).toBe("critical");
  });

  it("takes an app's own thresholds", () => {
    expect(meterState(55, [50, 90])).toBe("warn");
    expect(meterState(90, [50, 90])).toBe("critical");
    expect(meterState(49, [50, 90])).toBe("ok");
  });
});

describe("RingMeter", () => {
  it("draws the 34 px ring with its figure, named for assistive technology", () => {
    const markup = html(<RingMeter value={44} />);
    expect(markup).toContain("gt-ring gt-ring-ok");
    expect(markup).toContain("width:34px;height:34px");
    expect(markup).toContain('viewBox="0 0 54 54"');
    expect(markup).toContain('role="img"');
    expect(markup).toContain('aria-label="44 percent"');
    expect(markup).toContain("stroke:var(--meter-track)");
    expect(markup).toContain("stroke:var(--meter-ok)");
    expect(markup).toContain('stroke-dashoffset="77.4"');
    expect(markup).toContain("--gt-circ:138.2");
    expect(markup).toContain('<span class="gt-ring-num">44</span>');
  });

  it("turns amber from 60 and red from 80", () => {
    expect(html(<RingMeter value={61} />)).toContain("stroke:var(--meter-warn)");
    expect(html(<RingMeter value={61} />)).toContain("gt-ring-warn");
    expect(html(<RingMeter value={83} />)).toContain("stroke:var(--meter-critical)");
    expect(html(<RingMeter value={50} thresholds={[40, 45]} />)).toContain("gt-ring-critical");
  });

  it("takes a label and a colour of its own", () => {
    const markup = html(<RingMeter value={30} label="Context, 30 percent" color="paused" />);
    expect(markup).toContain('aria-label="Context, 30 percent"');
    expect(markup).toContain("stroke:var(--status-paused)");
  });

  it("clamps the arc at full", () => {
    expect(html(<RingMeter value={140} />)).toContain('stroke-dashoffset="0.0"');
  });

  it("draws the hero ring at 132 px with ticks at the marks and a percent sign", () => {
    const markup = html(<RingMeter value={58} size="hero" />);
    expect(markup).toContain("gt-ring-hero");
    expect(markup).toContain("width:132px;height:132px");
    expect(markup).toContain('viewBox="0 0 132 132"');
    expect(markup).toContain("stroke:var(--meter-track-hero)");
    expect(markup.match(/stroke:var\(--meter-tick\)/g)).toHaveLength(3);
    expect(markup).toContain("--gt-circ:351.9");
    expect(markup).toContain('<span class="gt-ring-pct">%</span>');
  });

  it("takes its own ticks", () => {
    const markup = html(<RingMeter value={20} size="hero" ticks={[50]} />);
    expect(markup.match(/stroke:var\(--meter-tick\)/g)).toHaveLength(1);
  });
});

describe("Progress", () => {
  it("draws a 44 px bar and writes the count, as a progress bar with a value text", () => {
    const markup = html(<Progress value={4} max={7} />);
    expect(markup).toContain('role="progressbar"');
    expect(markup).toContain('aria-valuenow="4"');
    expect(markup).toContain('aria-valuemax="7"');
    expect(markup).toContain('aria-valuetext="4 of 7"');
    expect(markup).toContain("width:44px");
    expect(markup).toContain("width:57.14");
    expect(markup).toContain(">4 of 7<");
    expect(markup).toContain("background:var(--status-working)");
  });

  it("takes a width, a tone and a label, and holds at zero with no maximum", () => {
    const markup = html(
      <Progress value={2} max={4} width={80} tone="attention" label="2 of 4 left" />,
    );
    expect(markup).toContain("width:80px");
    expect(markup).toContain("background:var(--status-attention)");
    expect(markup).toContain('aria-valuetext="2 of 4 left"');
    expect(html(<Progress value={3} max={0} />)).toContain("width:0%");
  });
});

describe("StatusBar", () => {
  const segments = [
    { value: 6, tone: "working", label: "working" },
    { value: 3, tone: "attention", label: "frozen on you" },
  ];

  it("repeats each count in words in the legend, and hides the bar from assistive technology", () => {
    const markup = html(<StatusBar segments={segments} />);
    expect(markup).toContain("6 working");
    expect(markup).toContain("3 frozen on you");
    expect(markup).toContain('aria-hidden="true"');
    expect(markup).toContain("flex:0.6666666666666666");
    expect(markup).toContain("background:var(--status-attention)");
  });

  it("names the bar itself when the legend is off", () => {
    const markup = html(<StatusBar segments={segments} legend={false} />);
    expect(markup).not.toContain("gt-sbar-legend");
    expect(markup).toContain('role="img"');
    expect(markup).toContain('aria-label="6 working, 3 frozen on you"');
  });
});

describe("MeterCard", () => {
  const segments = [
    { label: "agents", value: "61.60", tone: "secondary", pct: 77 },
    { label: "the app, asks", value: "6.80", tone: "accent", pct: 8.5 },
  ];

  it("splits a total into parts, with a note that says what the total does and does not do", () => {
    const markup = html(
      <MeterCard
        title="Spend today"
        total="68.40"
        segments={segments}
        note="It warns, it never stops anything."
      />,
    );
    expect(markup).toContain("Spend today");
    expect(markup).toContain("68.40");
    expect(markup).toContain("width:77%");
    expect(markup).toContain("width:8.5%");
    expect(markup).toContain("<b>61.60</b>");
    expect(markup).toContain("It warns, it never stops anything.");
  });

  it("hides the bar when there is no limit", () => {
    const markup = html(<MeterCard title="Storage" segments={segments} bar={false} />);
    expect(markup).not.toContain("gt-spend-bar");
    expect(markup).not.toContain("gt-spend-total");
  });
});

describe("Address", () => {
  it("is icon, name, project and number, each in its own element", () => {
    const markup = html(<Address scope="agent" name="backend" project="gadvisory" session={18} />);
    expect(markup).toContain("color:var(--scope-agent)");
    expect(markup).toContain('<span class="gt-address-name">backend</span>');
    expect(markup).toContain('<span class="gt-address-project">gadvisory</span>');
    expect(markup).toContain('<span class="gt-address-session">#18</span>');
  });

  it("keeps a fixed icon and colour for every scope", () => {
    expect(scopes.organization).toEqual({
      icon: "organization",
      color: "var(--scope-organization)",
    });
    expect(scopes.task?.icon).toBe("ticket");
    expect(scopes.you?.icon).toBe("person");
    expect(Object.keys(scopes)).toHaveLength(10);
    for (const [name, scope] of Object.entries(scopes)) {
      expect(html(<Address scope={name} name="x" />), name).toContain(`color:${scope.color}`);
    }
  });

  it("takes an icon and colour of its own, and reads an unknown scope as a project", () => {
    expect(html(<Address icon="bolt" color="var(--accent)" name="job" />)).toContain(
      "color:var(--accent)",
    );
    expect(html(<Address scope="mystery" name="x" />)).toContain("color:var(--scope-project)");
  });

  it("writes session 0", () => {
    expect(html(<Address name="x" session={0} />)).toContain("#0");
  });
});

describe("RefChip", () => {
  it("is a link in mono, to # until it has a destination", () => {
    const markup = html(<RefChip>src/media/resize-worker.ts</RefChip>);
    expect(markup).toContain('class="gt-thing"');
    expect(markup).toContain('href="#"');
    expect(
      html(
        <RefChip href="/commit/af31bd" kind="commit">
          af31bd
        </RefChip>,
      ),
    ).toContain('href="/commit/af31bd"');
  });

  it("draws an icon for each kind at 10 px", () => {
    for (const kind of ["file", "folder", "task", "commit", "decision", "agent", "link"] as const) {
      expect(html(<RefChip kind={kind}>x</RefChip>), kind).toContain('width="10"');
    }
    expect(html(<RefChip icon="bolt">x</RefChip>)).toContain("<path");
  });
});
