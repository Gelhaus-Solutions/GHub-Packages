import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  Address,
  Button,
  ConnectionStatus,
  InboxItem,
  Rail,
  Sheet,
  StepBar,
  TabBar,
  type Brand,
  type KindPreset,
  type NavItem,
} from "./index.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(node);

/** An app's own preset, in the shape an app passes as data. */
function Mark() {
  return <svg width="28" height="28" viewBox="0 0 32 32" role="img" aria-label="GName" />;
}
const brand: Brand = { name: "GName", subtitle: "self hosted", mark: Mark };
const nav: NavItem[] = [
  { key: "home", label: "Home", icon: "home" },
  { key: "queue", label: "Needs you", icon: "needs-you", countTone: "inverse" },
  { key: "agents", label: "Agents", icon: "agent" },
  { key: "projects", label: "Projects", icon: "project" },
  { key: "memory", label: "Memory", icon: "memory" },
];
const phoneTabs: NavItem[] = [
  { key: "queue", label: "Queue", icon: "decision" },
  { key: "agents", label: "Agents", icon: "agent" },
  { key: "projects", label: "Projects", icon: "project" },
  { key: "policy", label: "Policy", icon: "restriction" },
];
const kinds = {
  decision: { label: "Decision", icon: "decision", tone: "question", verb: "Answer" },
  approval: { label: "Approval", icon: "approval", tone: "attention", verb: "Approve" },
} satisfies Record<string, KindPreset>;

describe("Rail", () => {
  const rail = (props: Partial<React.ComponentProps<typeof Rail>> = {}) =>
    html(
      <Rail
        brand={brand}
        search={{ placeholder: "Jump to a project", kbd: "⌘K" }}
        items={nav}
        active="memory"
        counts={{ queue: 14 }}
        {...props}
      />,
    );

  it("is a navigation landmark named by the app, with the lockup and every destination as a link", () => {
    const markup = rail();
    expect(markup).toContain('<nav aria-label="GName" class="gt-rail">');
    expect(markup).toContain("self hosted");
    expect(markup.match(/class="gt-nav"/g)).toHaveLength(5);
    expect(markup).toContain('href="#"');
    expect(markup).toContain("Needs you");
  });

  it("marks the current destination with aria-current", () => {
    const markup = rail();
    expect(markup.match(/aria-current="page"/g)).toHaveLength(1);
    expect(markup).toMatch(/aria-current="page"[^>]*>[^]*?Memory/u);
  });

  it("shows a count from the map or the item, inverse where the item says so, and hides zero", () => {
    const markup = rail();
    expect(markup).toContain('<span class="gt-count gt-count-inverse">14</span>');
    const own = html(
      <Rail
        brand={{ name: "GName" }}
        items={[
          { key: "a", label: "A", count: 5 },
          { key: "b", label: "B", count: 0 },
        ]}
      />,
    );
    expect(own.match(/gt-count/g)).toHaveLength(1);
  });

  it("takes an href for each item, so a route is a real link", () => {
    expect(
      html(<Rail brand={{ name: "GName" }} items={[{ key: "home", label: "Home", href: "/" }]} />),
    ).toContain('href="/"');
  });

  it("draws the jump field with its hint, or none with search false", () => {
    expect(rail()).toContain("Jump to a project");
    expect(rail()).toContain("⌘K");
    expect(rail({ search: false })).not.toContain("gt-search");
    expect(html(<Rail items={[]} />)).toContain("Jump to");
  });

  it("gives the jump field every search field attribute, so an app can wire it", () => {
    const markup = rail({ search: { placeholder: "Jump to an app", name: "q", form: "jump" } });
    expect(markup).toContain('name="q"');
    expect(markup).toContain('form="jump"');
    expect(markup).toContain('aria-label="Jump to an app"');
    expect(markup).toContain("gt-search-rail");
  });

  it("draws each destination through the app's own link when given one", () => {
    const markup = rail({
      items: [
        { key: "home", label: "Home", href: "/" },
        { key: "apps", label: "Apps", href: "/apps" },
      ],
      active: "apps",
      renderLink: ({ href, children, ...link }) => (
        <a {...link} href={href} data-router="">
          {children}
        </a>
      ),
    });
    expect(markup.match(/data-router=""/g)).toHaveLength(2);
    expect(markup).toContain('<a class="gt-nav" aria-current="page" href="/apps" data-router="">');
    expect(markup).toContain('<span class="gt-nav-label">Apps</span>');
  });

  it("draws sections with an add button named for what it adds, and the footer", () => {
    const markup = rail({
      sections: [
        {
          label: "Pinned",
          onAdd: () => undefined,
          addLabel: "Pin a project",
          items: [{ label: "gadvisory", tone: "attention", count: 4 }],
        },
      ],
      footer: <ConnectionStatus label="runner, 12 of 12 slots" />,
    });
    expect(markup).toContain("Pinned");
    expect(markup).toContain('aria-label="Pin a project"');
    expect(markup).toContain("background:var(--status-attention)");
    expect(markup).toContain('<span class="gt-pin-n">4</span>');
    expect(markup).toContain("gt-rail-foot");
    expect(markup).toContain("runner, 12 of 12 slots");
  });

  it("falls back to a generic name for the landmark when the name is not text", () => {
    expect(html(<Rail brand={{ name: <b>G</b> }} items={[]} />)).toContain(
      'aria-label="Navigation"',
    );
  });

  it("sets a name in plain type for an app without a mark", () => {
    expect(
      html(<Rail brand={{ name: "GName", subtitle: "self hosted" }} items={[]} search={false} />),
    ).not.toContain("<svg");
    expect(
      html(<Rail brand={{ name: "GName", mark: Mark }} items={[]} search={false} />),
    ).toContain("<svg");
  });
});

describe("TabBar", () => {
  it("is a navigation landmark of buttons, the current one marked", () => {
    const markup = html(<TabBar items={phoneTabs} active="agents" label="Sections" />);
    expect(markup).toContain('<nav class="gt-tabbar" aria-label="Sections">');
    expect(markup.match(/class="gt-tabbar-item"/g)).toHaveLength(4);
    expect(markup.match(/aria-current="page"/g)).toHaveLength(1);
    expect(markup).toContain('width="20"');
  });
});

describe("Sheet in place", () => {
  it("is a dialog named by its title, at 560 px, with the close button, footnote and actions", () => {
    const markup = html(
      <Sheet
        title="Research"
        footnote="Counted in the app's own spend."
        actions={[
          <Button key="c">Cancel</Button>,
          <Button key="s" variant="primary">
            Start research
          </Button>,
        ]}
      >
        <p>body</p>
      </Sheet>,
    );
    expect(markup).toContain('role="dialog"');
    expect(markup).toContain("width:560px");
    const id = /aria-labelledby="([^"]+)"/.exec(markup)?.[1];
    expect(markup).toContain(`id="${id}" class="gt-sheet-title"`);
    expect(markup).toContain('aria-label="Close"');
    expect(markup).toContain("Counted in the app&#x27;s own spend.");
    expect(markup).toContain("Start research");
    expect(markup).not.toContain("aria-modal");
    expect(markup).not.toContain("gt-scrim");
  });

  it("takes a width and a close label, and draws nothing while closed", () => {
    const markup = html(
      <Sheet title="T" width={640} closeLabel="Schliessen">
        x
      </Sheet>,
    );
    expect(markup).toContain("width:640px");
    expect(markup).toContain('aria-label="Schliessen"');
    expect(
      html(
        <Sheet title="T" open={false}>
          x
        </Sheet>,
      ),
    ).toBe("");
  });

  it("draws no foot without a footnote or actions", () => {
    expect(html(<Sheet title="T">x</Sheet>)).not.toContain("gt-sheet-foot");
  });
});

describe("InboxItem", () => {
  it("is a card with the kind's icon and word in its tone, a two line summary and who it is from", () => {
    const markup = html(
      <InboxItem
        kind={kinds.decision}
        age="14m"
        summary="Move the Terraform state now, or wait?"
        who={<Address scope="agent" name="infra" project="gadvisory" session={3} />}
      />,
    );
    expect(markup).toContain('role="option"');
    expect(markup).toContain('aria-selected="false"');
    expect(markup).toContain("color:var(--status-question)");
    expect(markup).toContain(
      '<span class="gt-qcard-kind" style="color:var(--status-question)">Decision</span>',
    );
    expect(markup).toContain('<span class="gt-qcard-age">14m</span>');
    expect(markup).toContain("gt-address");
    expect(markup).not.toContain("border-left");
  });

  it("carries a 3 px bar in its tone when it holds something up, and marks the selected card", () => {
    const markup = html(
      <InboxItem kind={kinds.approval} summary="Wants to run DELETE" blocking selected />,
    );
    expect(markup).toContain("border-left:3px solid var(--status-attention)");
    expect(markup).toContain('aria-selected="true"');
  });

  it("takes focus and Enter and Space only when it can be clicked", () => {
    expect(html(<InboxItem kind="Review" summary="x" />)).not.toContain("tabindex");
    expect(html(<InboxItem kind="Review" summary="x" onClick={() => undefined} />)).toContain(
      'tabindex="0"',
    );
  });

  it("is a button read as pressed with role button, so a checkbox can stand beside it", () => {
    const markup = html(
      <InboxItem role="button" kind="Review" summary="x" selected onClick={() => undefined} />,
    );
    expect(markup).toContain('role="button"');
    expect(markup).toContain('aria-pressed="true"');
    expect(markup).not.toContain("aria-selected");
    expect(markup).toContain('tabindex="0"');
    expect(html(<InboxItem role="button" kind="Review" summary="x" />)).toContain(
      'aria-pressed="false"',
    );
  });

  it("keeps the raw name of a kind it does not know", () => {
    const markup = html(<InboxItem kind="mystery_kind" summary="x" />);
    expect(markup).toContain("mystery_kind");
    expect(markup).toContain("color:var(--text-secondary)");
  });

  it("is one line as a row: a 112 px kind column, summary, priority, who, age and an action", () => {
    const markup = html(
      <InboxItem
        layout="row"
        kind={{ label: "Expiring", icon: "clock", tone: "attention" }}
        blocking
        summary="Deploy key for gcontrol expires in 3 days"
        priority="medium"
        who="gcontrol"
        age="1h"
        action="Rotate"
      />,
    );
    expect(markup).toContain("gt-qrow");
    expect(markup).toContain("border-left:3px solid var(--status-attention)");
    expect(markup).toContain(
      '<span class="gt-qrow-summary">Deploy key for gcontrol expires in 3 days</span>',
    );
    expect(markup).toContain("medium");
    expect(markup).toContain('<span class="gt-qrow-agent">gcontrol</span>');
    expect(markup).toContain('<span class="gt-qrow-age">1h</span>');
    expect(markup).toContain("Rotate");
    expect(markup).not.toContain('role="option"');
  });

  it("has no action column without an action", () => {
    expect(html(<InboxItem layout="row" kind="x" summary="s" age="1h" />)).not.toContain(
      "gt-qrow-action",
    );
  });
});

describe("StepBar", () => {
  it("shows the position, a pip for each step with the done ones and the current one marked, and the three actions", () => {
    const markup = html(
      <StepBar
        title="Working through what is frozen"
        index={2}
        total={5}
        next="Next: auth, gvault"
      />,
    );
    expect(markup).toContain("Working through what is frozen");
    expect(markup).toContain("2 of 5");
    expect(markup.match(/class="gt-wtbar-pip[ "]/g)).toHaveLength(5);
    expect(markup.match(/gt-wtbar-pip-done/g)).toHaveLength(1);
    expect(markup.match(/gt-wtbar-pip-now/g)).toHaveLength(1);
    expect(markup).toContain("Next: auth, gvault");
    expect(markup).toContain("Previous");
    expect(markup).toContain("Skip for now");
    expect(markup).toContain("Stop");
    expect(markup).toContain('<span class="gt-kbd">K</span>');
    expect(markup).toContain('<span class="gt-kbd">J</span>');
  });

  it("takes its own labels", () => {
    const markup = html(
      <StepBar title="t" previousLabel="Zurück" skipLabel="Später" stopLabel="Beenden" />,
    );
    expect(markup).toContain("Zurück");
    expect(markup).toContain("Später");
    expect(markup).toContain("Beenden");
    expect(markup).toContain("1 of 1");
  });
});
