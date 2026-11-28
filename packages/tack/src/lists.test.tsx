import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Address, FoldedRow, ListGroup, ListRow, ListState, Pill } from "./index.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(node);

describe("ListGroup and ListRow", () => {
  it("heads rows with their project and count, and names the listbox by the heading", () => {
    const markup = html(
      <ListGroup name="gcontrol" count={3}>
        <ListRow title="Stage deploys need the VPN profile" />
      </ListGroup>,
    );
    expect(markup).toContain("gt-group-name");
    expect(markup).toContain("gcontrol");
    expect(markup).toContain('<span class="gt-group-count">3</span>');
    expect(markup).toContain("color:var(--scope-project)");
    const id = /id="([^"]+)" class="gt-group-name"/.exec(markup)?.[1];
    expect(id).toBeDefined();
    expect(markup).toContain(`role="listbox" aria-labelledby="${id}"`);
  });

  it("takes another icon and colour for a group that is not a project", () => {
    const markup = html(
      <ListGroup name="Owners" icon="person" iconColor="var(--scope-you)">
        x
      </ListGroup>,
    );
    expect(markup).toContain("color:var(--scope-you)");
    expect(markup).not.toContain("gt-group-count");
  });

  it("draws one line per item: lead icon, kind tag, title, meta and a trailing value", () => {
    const markup = html(
      <ListRow
        icon="clock"
        iconTone="attention"
        tag="procedure"
        title="Rotate the stage TLS cert"
        meta="project"
        trail="review due 20 Sep"
        trailTone="attention"
      />,
    );
    expect(markup).toContain('role="option"');
    expect(markup).toContain('tabindex="0"');
    expect(markup).toContain('aria-selected="false"');
    expect(markup).toContain(
      '<span class="gt-row-tag"><span class="gt-tag">procedure</span></span>',
    );
    expect(markup).toContain('<span class="gt-row-title">Rotate the stage TLS cert</span>');
    expect(markup).toContain("gt-row-meta");
    expect(markup).toContain("color:var(--status-attention)");
  });

  it("marks the selected row, and leaves out a tag, icon and trail it was not given", () => {
    const markup = html(<ListRow title="Only a title" selected />);
    expect(markup).toContain('aria-selected="true"');
    expect(markup).not.toContain("gt-row-tag");
    expect(markup).not.toContain("gt-row-lead");
    expect(markup).not.toContain("gt-row-trail");
  });
});

describe("ListState", () => {
  it("draws shimmer rows while loading, as a busy status", () => {
    const markup = html(<ListState kind="loading" />);
    expect(markup).toContain('aria-busy="true"');
    expect(markup).toContain('role="status"');
    expect(markup).toContain('aria-label="Loading"');
    expect(markup.match(/gt-skeleton/g)).toHaveLength(3);
    expect(html(<ListState kind="loading" rows={5} />).match(/gt-skeleton/g)).toHaveLength(5);
  });

  it("says what would appear when empty", () => {
    const markup = html(
      <ListState text="Anything that needs you appears here the moment it is raised." />,
    );
    expect(markup).toContain("Nothing here yet.");
    expect(markup).toContain("Anything that needs you appears here");
    expect(html(<ListState title="Nothing to restart." />)).toContain("Nothing to restart.");
  });

  it("never draws could not load as empty, and names the status and time it was given", () => {
    const markup = html(<ListState kind="error" thing="Needs you" status="503" time="14:08" />);
    expect(markup).toContain('role="alert"');
    expect(markup).toContain("Needs you did not load, so this is not an empty list.");
    expect(markup).toContain("The server answered 503 at 14:08.");
    expect(markup).toContain("Try again");
    expect(markup).not.toContain("Nothing here yet");
  });

  it("does not make up a status or a time", () => {
    const markup = html(<ListState kind="error" />);
    expect(markup).toContain("This list did not load, so this is not an empty list.");
    expect(markup).not.toContain("The server answered");
    expect(html(<ListState kind="error" status="502" />)).toContain("The server answered 502.");
  });

  it("takes its own retry label and text", () => {
    const markup = html(
      <ListState kind="error" text="The runner did not answer." retryLabel="Load again" />,
    );
    expect(markup).toContain("The runner did not answer.");
    expect(markup).toContain("Load again");
  });

  it("counts the rows it cannot read, and says they still count", () => {
    const markup = html(<ListState kind="unreadable" count={2} things="entries" />);
    expect(markup).toContain("2 entries this build cannot read.");
    expect(markup).toContain("They still count in every total on this page.");
    expect(html(<ListState kind="unreadable" />)).toContain("Some items this build cannot read.");
  });
});

describe("FoldedRow", () => {
  it("is collapsed by default, with Show and no body", () => {
    const markup = html(
      <FoldedRow label="Weight" value="1.34" summary={<Pill tone="attention">fading</Pill>}>
        <p>detail</p>
      </FoldedRow>,
    );
    expect(markup).toContain('data-open="false"');
    expect(markup).toContain('aria-expanded="false"');
    expect(markup).toContain(">Show<");
    expect(markup).toContain('<span class="gt-fold-value">1.34</span>');
    expect(markup).toContain("fading");
    expect(markup).not.toContain("detail");
    expect(markup).not.toContain("aria-controls");
  });

  it("starts open with Hide, the body, and the head pointing at it", () => {
    const markup = html(
      <FoldedRow
        label="Held up"
        summary={["last 17 Sep in ", <Address key="a" scope="agent" name="infra" />]}
        open
      >
        <p>Each is a session that cited this entry.</p>
      </FoldedRow>,
    );
    expect(markup).toContain('data-open="true"');
    expect(markup).toContain('aria-expanded="true"');
    expect(markup).toContain(">Hide<");
    expect(markup).toContain("Each is a session that cited this entry.");
    const controls = /aria-controls="([^"]+)"/.exec(markup)?.[1];
    expect(markup).toContain(`id="${controls}" class="gt-fold-body"`);
    expect(markup).not.toContain("gt-fold-value");
  });
});
