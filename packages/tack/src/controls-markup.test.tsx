import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  AnswerOptions,
  Checkbox,
  Dropdown,
  Menu,
  NoteField,
  SaveBar,
  SearchField,
  SegmentedControl,
  SettingRow,
  SourceChip,
  Tabs,
  Toggle,
} from "./index.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(node);

describe("SegmentedControl", () => {
  it("is a radio group with one tab stop, on the first option when none is chosen", () => {
    const markup = html(
      <SegmentedControl label="Sort" options={["Oldest first", "Lowest weight"]} />,
    );
    expect(markup).toContain('role="radiogroup"');
    expect(markup).toContain('aria-label="Sort"');
    expect(markup.match(/role="radio"/g)).toHaveLength(2);
    expect(markup).toContain('aria-checked="true" tabindex="0"');
    expect(markup).toContain('aria-checked="false" tabindex="-1"');
  });

  it("takes options with a value, a label and a count, and the md size", () => {
    const markup = html(
      <SegmentedControl
        size="md"
        value="open"
        options={[
          { value: "all", label: "All", count: 34 },
          { value: "open", label: "Open", count: 31 },
        ]}
      />,
    );
    expect(markup).toContain("gt-seg gt-seg-md");
    expect(markup).toContain("All 34");
    expect(markup).toContain('aria-checked="true" tabindex="0">Open 31');
  });
});

describe("Tabs", () => {
  it("is a tab list with the current tab selected and the only tab stop", () => {
    const markup = html(
      <Tabs
        label="Agent"
        value="sessions"
        tabs={[
          { value: "overview", label: "Overview" },
          { value: "sessions", label: "Sessions", count: 22 },
        ]}
      />,
    );
    expect(markup).toContain('role="tablist"');
    expect(markup).toContain('aria-label="Agent"');
    expect(markup.match(/role="tab"/g)).toHaveLength(2);
    expect(markup).toContain('aria-selected="true" tabindex="0"');
    expect(markup).toContain('aria-selected="false" tabindex="-1"');
    expect(markup).toContain('<span class="gt-tab-count">22</span>');
  });

  it("points a tab at its panel", () => {
    const markup = html(
      <Tabs tabs={[{ value: "a", label: "A", id: "tab-a", controls: "panel-a" }]} />,
    );
    expect(markup).toContain('id="tab-a"');
    expect(markup).toContain('aria-controls="panel-a"');
  });
});

describe("Toggle and Checkbox", () => {
  it("is a switch that says whether it is on", () => {
    expect(html(<Toggle label="Only what applies" checked />)).toContain('role="switch"');
    expect(html(<Toggle label="Only what applies" checked />)).toContain('aria-checked="true"');
    expect(html(<Toggle label="x" />)).toContain('aria-checked="false"');
    expect(html(<Toggle label="x" disabled />)).toContain("disabled");
    expect(html(<Toggle aria-label="Enabled" />)).toContain('aria-label="Enabled"');
  });

  it("is a checkbox named by its label, with the count as its description", () => {
    const markup = html(
      <Checkbox label="Faded" icon="faded" iconTone="paused" count={3} checked />,
    );
    expect(markup).toContain('role="checkbox"');
    expect(markup).toContain('tabindex="0"');
    expect(markup).toContain('aria-checked="true"');
    const labelled = /aria-labelledby="([^"]+)"/.exec(markup)?.[1];
    const described = /aria-describedby="([^"]+)"/.exec(markup)?.[1];
    expect(markup).toContain(`id="${labelled}" class="gt-check-label"`);
    expect(markup).toContain(`id="${described}" class="gt-check-count">3`);
    expect(markup).toContain("<svg");
  });

  it("draws no count and no tick while unchecked", () => {
    const markup = html(<Checkbox label="Stale" />);
    expect(markup).toContain('aria-checked="false"');
    expect(markup).not.toContain("gt-check-count");
    expect(markup).not.toContain("aria-describedby");
  });
});

describe("Dropdown and Menu", () => {
  it("is a trigger that has a listbox, 188 px wide, with the value and a chevron", () => {
    const markup = html(<Dropdown value="Any kind" />);
    expect(markup).toContain('aria-haspopup="listbox"');
    expect(markup).toContain("width:188px");
    expect(markup).toContain("Any kind");
    expect(markup).toContain("gt-dropdown-chev");
    expect(markup).not.toContain("aria-expanded");
  });

  it("puts the uppercase label above the trigger and into its name, and takes a width", () => {
    const markup = html(<Dropdown label="Owner" value="Anyone" width={140} />);
    expect(markup).toContain("gt-dropdown-label");
    expect(markup).toContain('class="gt-field-overline"');
    expect(markup).toContain("width:140px");
    expect(markup).toMatch(/aria-labelledby="[^"]+ [^"]+"/u);
  });

  it("says whether it is open once it owns its menu, and draws no menu while closed", () => {
    const markup = html(<Dropdown value="Any" groups={[{ items: [{ label: "A" }] }]} />);
    expect(markup).toContain('aria-expanded="false"');
    expect(markup).not.toContain("gt-menu");
  });

  it("draws an open menu below the trigger, wired to it", () => {
    const markup = html(
      <Dropdown value="Any" open groups={[{ items: [{ label: "A", selected: true }] }]} />,
    );
    expect(markup).toContain('aria-expanded="true"');
    const controls = /aria-controls="([^"]+)"/.exec(markup)?.[1];
    expect(markup).toContain(`id="${controls}" class="gt-menu-list"`);
    expect(markup).toContain("gt-dropdown-pop");
  });

  const groups = [
    {
      label: "Answer",
      items: [
        {
          icon: "decision" as const,
          tone: "question",
          label: "Decision",
          raw: "decision",
          count: 1,
        },
        { label: "Needs a person", raw: "needs_human", selected: true },
      ],
    },
    { label: "Restart", items: [], empty: "Nothing to restart right now." },
  ];

  it("draws grouped options with raw names and counts in a listbox", () => {
    const markup = html(
      <Menu groups={groups} label="Kind" footer="Unknown kinds are listed under Other." />,
    );
    expect(markup).toContain('role="listbox"');
    expect(markup).toContain('aria-label="Kind"');
    expect(markup.match(/role="group"/g)).toHaveLength(2);
    expect(markup.match(/role="option"/g)).toHaveLength(2);
    expect(markup).toContain('<span class="gt-menu-raw">decision</span>');
    expect(markup).toContain('<span class="gt-menu-count">1</span>');
    expect(markup).toContain('aria-selected="true"');
    expect(markup).toContain("Nothing to restart right now.");
    expect(markup).toContain("Unknown kinds are listed under Other.");
    expect(markup).toContain("width:330px");
  });

  it("names each group's heading for the group", () => {
    const markup = html(<Menu groups={groups} />);
    const id = /role="group" aria-labelledby="([^"]+)"/.exec(markup)?.[1];
    expect(markup).toContain(`id="${id}" class="gt-menu-group">Answer`);
  });

  it("is only drawn until it is given onSelect: no tab stop, no active descendant", () => {
    const markup = html(<Menu groups={groups} />);
    expect(markup).not.toContain("tabindex");
    expect(markup).not.toContain("aria-activedescendant");
    const live = html(<Menu groups={groups} onSelect={() => undefined} />);
    expect(live).toContain('tabindex="-1"');
    expect(live).toContain("aria-activedescendant");
    expect(live).toContain('data-active="true"');
  });
});

describe("SearchField and NoteField", () => {
  it("is a search input named by its placeholder", () => {
    const markup = html(<SearchField placeholder="Find an entry" />);
    expect(markup).toContain('type="search"');
    expect(markup).toContain('placeholder="Find an entry"');
    expect(markup).toContain('aria-label="Find an entry"');
    expect(markup).toContain('class="gt-search"');
  });

  it("is the rail's jump field with its hint, and takes a name of its own", () => {
    const markup = html(
      <SearchField variant="rail" placeholder="Jump to a project" kbd="⌘K" aria-label="Jump" />,
    );
    expect(markup).toContain("gt-search gt-search-rail");
    expect(markup).toContain('<span class="gt-kbd">⌘K</span>');
    expect(markup).toContain('aria-label="Jump"');
  });

  it("defaults to Search", () => {
    expect(html(<SearchField />)).toContain('placeholder="Search"');
  });

  it("is a text box with the note placeholder, named by it", () => {
    const markup = html(<NoteField />);
    expect(markup).toContain('placeholder="Add a note, or write your own answer"');
    expect(markup).toContain('aria-label="Add a note, or write your own answer"');
    expect(markup).toContain('rows="2"');
    expect(markup).not.toContain("gt-field");
  });

  it("is the phone version at 48 px", () => {
    expect(html(<NoteField phone />)).toContain("gt-note gt-note-phone");
  });

  it("labels the box by a real label and describes it by the help line", () => {
    const markup = html(
      <NoteField label="Question" help="Put it as you would to a colleague." rows={3} />,
    );
    const id = /<label for="([^"]+)" class="gt-field-label">Question/u.exec(markup)?.[1];
    expect(id).toBeDefined();
    expect(markup).toContain(`id="${id}"`);
    expect(markup).not.toContain("aria-label=");
    const help = /aria-describedby="([^"]+)"/.exec(markup)?.[1];
    expect(markup).toContain(`id="${help}" class="gt-field-help"`);
  });
});

describe("SettingRow, SourceChip and SaveBar", () => {
  it("says a value is set here in accent, from a layer, or built in", () => {
    expect(html(<SourceChip />)).toContain("gt-pill-accent");
    expect(html(<SourceChip />)).toContain("set here");
    expect(html(<SourceChip layer="Organization" />)).toContain("from Organization");
    expect(html(<SourceChip layer="built in" />)).toContain("built in");
    expect(html(<SourceChip layer="built in" />)).not.toContain("gt-pill-accent");
  });

  it("is label, help, control and the source chip, as a group named by its label", () => {
    const markup = html(
      <SettingRow
        label="Review after"
        help="Entries ask for a look after this long."
        control={<span>60 days</span>}
        from="Organization"
      />,
    );
    expect(markup).toContain("Review after");
    expect(markup).toContain("Entries ask for a look after this long.");
    expect(markup).toContain('<span class="gt-setting-control"><span>60 days</span></span>');
    expect(markup).toContain("from Organization");
    expect(markup).toContain('role="group"');
    const labelled = /aria-labelledby="([^"]+)"/.exec(markup)?.[1];
    expect(markup).toContain(`id="${labelled}" class="gt-setting-label"`);
  });

  it("is a lock, the label, a line and a ruling, with no control and no chip", () => {
    const markup = html(<SettingRow label="Delete memory" ruling control={<button>x</button>} />);
    expect(markup).toContain("gt-setting-ruling");
    expect(markup).toContain("a ruling");
    expect(markup).not.toContain("<button");
    expect(markup).not.toContain("gt-pill");
  });

  it("counts unsaved changes in the singular and the plural", () => {
    expect(html(<SaveBar changes={1} />)).toContain("1 change, not saved");
    expect(html(<SaveBar changes={3} />)).toContain("3 changes, not saved");
    const markup = html(<SaveBar changes={2} />);
    expect(markup).toContain("Discard");
    expect(markup).toContain("gt-btn-primary");
    expect(markup).toContain(">Save<");
  });

  it("says a version conflict as an alert, with what is kept and both ways out", () => {
    const markup = html(<SaveBar conflict changes={4} />);
    expect(markup).toContain('role="alert"');
    expect(markup).toContain("Someone saved these settings after you opened the page.");
    expect(markup).toContain(
      "Your 4 changes are kept here. Load theirs to compare, then save again.",
    );
    expect(markup).toContain("Load their version");
    expect(markup).toContain("Save mine over theirs");
  });
});

describe("AnswerOptions", () => {
  const options = [
    { title: "Still true.", cost: "Verifies it: weight back to full." },
    { title: "Retire it.", cost: "Kept on record with your note." },
  ];

  it("numbers the answers with what each costs, then None of these, a note and the answer button", () => {
    const markup = html(
      <AnswerOptions
        options={options}
        aria-label="Is it still true?"
        footnote="None of these costs a run."
      />,
    );
    expect(markup).toContain('role="radiogroup"');
    expect(markup).toContain('aria-label="Is it still true?"');
    expect(markup.match(/role="radio"/g)).toHaveLength(3);
    expect(markup).toContain('<span class="gt-answer-num">1</span>');
    expect(markup).toContain('<span class="gt-answer-num">2</span>');
    expect(markup).toContain("Verifies it: weight back to full.");
    expect(markup).toContain("None of these");
    expect(markup).toContain("gt-note");
    expect(markup).toContain(">Answer<");
    expect(markup).toContain("None of these costs a run.");
    expect(markup).toContain('aria-checked="false" tabindex="0"');
  });

  it("reads Answer with the number once one is chosen", () => {
    expect(html(<AnswerOptions options={options} selected={1} />)).toContain("Answer with 2");
    expect(html(<AnswerOptions options={options} selected="none" />)).toContain(">Answer<");
    expect(html(<AnswerOptions options={options} submitLabel="Send" />)).toContain(">Send<");
  });

  it("selects in violet for a decision, and leaves out the none row and the note on request", () => {
    expect(html(<AnswerOptions options={options} tone="question" />)).toContain(
      "gt-answers-question",
    );
    const markup = html(<AnswerOptions options={options} none={false} note={false} />);
    expect(markup).not.toContain("None of these");
    expect(markup).not.toContain("gt-note");
  });

  it("is the phone version: 52 px violet button, short note placeholder, no footnote or none hint", () => {
    const markup = html(
      <AnswerOptions
        options={options}
        phone
        tone="question"
        footnote="Not shown."
        noneHint="Not shown either."
      />,
    );
    expect(markup).toContain("gt-answers-phone");
    expect(markup).toContain("gt-btn-question gt-btn-phone gt-btn-block");
    expect(markup).toContain('placeholder="Add a note"');
    expect(markup).not.toContain("Not shown");
  });
});
