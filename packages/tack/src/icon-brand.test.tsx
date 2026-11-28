import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button, Icon, Kbd, Lockup, iconNames, type IconName } from "./index.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(node);

describe("Icon", () => {
  it("draws a 16 px stroke in currentColor, hidden from assistive technology", () => {
    const markup = html(<Icon name="home" />);
    expect(markup).toContain('width="16"');
    expect(markup).toContain('viewBox="0 0 16 16"');
    expect(markup).toContain('stroke="currentColor"');
    expect(markup).toContain('stroke-width="1.8"');
    expect(markup).toContain('stroke-linecap="round"');
    expect(markup).toContain('aria-hidden="true"');
    expect(markup).toContain("gt-icon");
  });

  it("takes a size, a stroke width and a tone", () => {
    const markup = html(<Icon name="warning" size={12} strokeWidth={2} color="attention" />);
    expect(markup).toContain('width="12"');
    expect(markup).toContain('stroke-width="2"');
    expect(markup).toContain("color:var(--status-attention)");
  });

  it("passes a var() colour through, and reads an unknown tone as text-secondary", () => {
    expect(html(<Icon name="agent" color="var(--scope-agent)" />)).toContain(
      "color:var(--scope-agent)",
    );
    expect(html(<Icon name="agent" color="nonsense" />)).toContain("color:var(--text-secondary)");
  });

  it("becomes an image with a name when given a title", () => {
    const markup = html(<Icon name="info" title="Information" />);
    expect(markup).toContain('role="img"');
    expect(markup).toContain('aria-label="Information"');
    expect(markup).not.toContain("aria-hidden");
  });

  it("draws nothing for a name it does not have", () => {
    expect(html(<Icon name={"not-an-icon" as IconName} />)).toBe("");
  });

  it("has the seventy seven icons of the set, each of which draws", () => {
    expect(iconNames).toHaveLength(77);
    for (const name of ["home", "needs-you", "awaiting-answer", "chevron-down", "scratch"]) {
      expect(iconNames).toContain(name);
    }
    for (const name of iconNames)
      expect(html(<Icon name={name} />), name).toMatch(/<(path|circle|rect)\b/u);
  });
});

describe("Lockup", () => {
  it("sets the name and subtitle, and draws a mark given as a component", () => {
    const Mark = () => (
      <svg width="28" height="28" viewBox="0 0 32 32" role="img" aria-label="GName" />
    );
    const markup = html(<Lockup mark={Mark} name="GName" subtitle="self hosted" />);
    expect(markup).toContain("gt-lockup-name");
    expect(markup).toContain("GName");
    expect(markup).toContain("gt-lockup-sub");
    expect(markup).toContain("self hosted");
    expect(markup).toContain('width="28"');
  });

  it("sets the name in plain type when there is no mark", () => {
    const markup = html(<Lockup name="GName" />);
    expect(markup).not.toContain("<svg");
    expect(markup).not.toContain("gt-lockup-sub");
  });
});

describe("Button and Kbd", () => {
  it("is a secondary md button of type button by default", () => {
    const markup = html(<Button>Create</Button>);
    expect(markup).toContain('type="button"');
    expect(markup).toContain('class="gt-btn"');
    expect(markup).toContain("Create");
  });

  it("names every variant and size as a class", () => {
    for (const variant of [
      "primary",
      "strong",
      "danger",
      "attention",
      "question",
      "link",
    ] as const) {
      expect(html(<Button variant={variant}>Go</Button>)).toContain(`gt-btn-${variant}`);
    }
    expect(html(<Button size="sm">Go</Button>)).toContain("gt-btn-sm");
    expect(
      html(
        <Button size="phone" block>
          Go
        </Button>,
      ),
    ).toContain("gt-btn-phone gt-btn-block");
  });

  it("draws an icon at 12 px, 16 on the phone, and a keyboard hint", () => {
    expect(html(<Button icon="play">Go</Button>)).toContain('width="12"');
    expect(
      html(
        <Button icon="play" size="phone">
          Go
        </Button>,
      ),
    ).toContain('width="16"');
    expect(html(<Button kbd="K">Go</Button>)).toContain('<span class="gt-kbd">K</span>');
  });

  it("passes disabled and submit through", () => {
    const markup = html(
      <Button disabled type="submit">
        Save
      </Button>,
    );
    expect(markup).toContain("disabled");
    expect(markup).toContain('type="submit"');
  });

  it("draws a keyboard hint on its own", () => {
    expect(html(<Kbd>⌘K</Kbd>)).toBe('<span class="gt-kbd">⌘K</span>');
  });
});
