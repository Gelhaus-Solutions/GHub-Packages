# @ghub/tack

Tack, the design system of the GHub apps, as React components: forty four hand-rolled accessible components, the tokens and the three typefaces. No Radix, no shadcn, no headless component libraries.

Dark only, one accent. Blocked beats busy, motion reports state, and every state is a colour, an icon and a word together.

## Use

```sh
pnpm add @ghub/tack
```

Import the styles once, at the root of the app:

```tsx
// app/layout.tsx
import "@ghub/tack/styles.css";
```

or in CSS, into a layer if utilities should win over the components' own rules:

```css
@import "tailwindcss";
@import "@ghub/tack/styles.css" layer(components);
```

`@ghub/tack/styles.css` is the tokens, the fonts (shipped in the package, resolved from the CSS), a `body` and `box-sizing` base, and the component styles. `@ghub/tack/tokens.css` is the custom properties alone.

Needs `react` and `react-dom` 19. ESM only. The styles are plain CSS with `gt-` classes, so nothing needs configuring in Tailwind or Next. Unlayered, they beat Tailwind utilities on the same element; import them into a layer as above to reverse that.

```tsx
import { PageHeader, Pill, StatusChip, Button } from "@ghub/tack";

<PageHeader
  title="Four agents are frozen on you."
  subtitle="Every runner slot is taken."
  actions={
    <Button variant="primary" icon="plus">
      Start an agent
    </Button>
  }
/>;
```

## Server and client

Only the components that hold state or run effects are client components: `AnswerOptions`, `Checkbox`, `Dropdown`, `FoldedRow`, `Menu`, `RingMeter`, `SegmentedControl`, `Sheet`, `Tabs`, `Toggle`. The rest render in a server component and attach a handler only when given one.

## Components

| Group      | Components                                                                                                                                                        |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shell      | `Rail`, `PageHeader`, `Tabs`, `TabBar`, `Banner`, `Sheet`, `Lockup`                                                                                               |
| Status     | `StatusChip`, `StatusDot`, `ConnectionStatus`, `Pill`, `CountPill`, `Tag`, `RingMeter`, `Progress`, `StatusBar`, `MeterCard`                                      |
| Content    | `Card`, `Tile`, `InboxItem`, `StepBar`, `KeyValues`, `Stat`, `SectionLabel`, `ListGroup`, `ListRow`, `ListState`, `FoldedRow`                                     |
| Inputs     | `Button`, `Kbd`, `SegmentedControl`, `Dropdown`, `Menu`, `Checkbox`, `Toggle`, `SearchField`, `NoteField`, `AnswerOptions`, `SettingRow`, `SourceChip`, `SaveBar` |
| References | `Address`, `RefChip`, `Icon`                                                                                                                                      |

Data: `statusPresets`, `scopes`, `iconNames`, `meterState`, `toneColor`. An app writes its own preset (brand, destinations, statuses, inbox kinds) and passes it as data: `StatusChip presets`, `Rail items`, `InboxItem kind`.

## Behaviour

- `Dropdown` is its own listbox, never a native select. With `groups` it opens a `Menu` below the trigger: arrows, Home, End, typeahead, Enter and Space choose, Escape and Tab close and return focus to the trigger. With only `onClick` it is a plain trigger.
- `Menu` is drawn only until it has `onSelect`.
- `SegmentedControl` and `AnswerOptions` are radio groups, `Tabs` a tab list: one tab stop, the arrow keys, Home and End move and choose.
- `TabBar` is a navigation landmark of buttons, the current one `aria-current="page"`.
- `Rail` draws each destination with `renderLink` when given one, so a router's own link (Next's `Link`) reaches it without a full load, and passes every `search` attribute to its jump field's input (`name` and `form`, or `value` and `onChange`).
- `Sheet` is the panel in place. With `modal` it is a dialog over the page: focus moves in, Tab stays inside, Escape and a click on the scrim call `onClose`, focus returns to what had it.
- `ListGroup` is a listbox named by its heading and `ListRow` an option; an `InboxItem` card is an option too, so put cards in an element with `role="listbox"`. With `role="button"` a card is a button in a plain list, `selected` read as pressed, so a checkbox can stand beside it.
- `Checkbox`, `Toggle`, `SegmentedControl`, `Tabs` and `AnswerOptions` are controlled when given their value and change handler, and otherwise start from the value.
- `ListState` writes the status, time and count only when it is given them.
- `RingMeter` counts its numeral to a new value over 600 ms; with reduced motion it is set directly. Every other motion is CSS and stops under `prefers-reduced-motion`.
- `StepBar` and the `kbd` of a `SearchField` or `Button` show hints; the app binds the keys.
- `Dropdown` draws its menu below the trigger in place, not in a portal, so an ancestor with `overflow: hidden`, such as the body of a `Sheet`, clips it.

## Tokens

The names are the design's: `--bg-base`, `--surface-2`, `--text-secondary`, `--status-attention`, `--accent`, `--space-16`, `--radius-card`, `--shadow-e3`, `--duration-pulse`, `--ease-entrance`. Each type style is a font shorthand, `--type-page-title`, with its tracking in `--tracking-page-title` where it has one.

Part of [GHub-Packages](https://github.com/Gelhaus-Solutions/GHub-Packages), the packages the Gelhaus Solutions products share.

## Licence

Elastic License 2.0. Source-available: you may read, self-host and modify it for your own organisation. You may not offer it as a service, and you may not circumvent the licence-key functionality. See the `LICENSE` file in this package.

Copyright (c) 2026 Gelhaus Solutions (Enno Gelhaus). Built and maintained by [Gelhaus Solutions](https://ennogelhaus.de).
