# @ghub/tack

## 0.2.0

### Minor Changes

- 6fc571c: `InboxItem` with `role="button"` is a button in a plain list: `selected` is read as pressed (`aria-pressed`), it takes focus, and it carries no `aria-selected`, so a control such as a checkbox can stand beside the card, which an option inside a listbox cannot hold. Without a role it is an option as before.
- 6fc571c: `Rail` takes `renderLink`, which draws each destination's link (its `href`, class, `aria-current` and label) with a router's own link such as Next's `Link`, so a destination is reached without a full load; without it a plain `<a>` as before. Its `search` now takes every search field attribute and passes them to the jump field's input, so an app can wire it (`name` and `form` for a form elsewhere, or `value`, `onChange` and `onKeyDown`); `placeholder` and `kbd` work as before.

## 0.1.0

### Minor Changes

- `@ghub/tack`, the Tack design system as React components: forty four components, the tokens and the three typefaces. Import `@ghub/tack/styles.css` once in the app, or `@ghub/tack/tokens.css` for the custom properties alone; needs react and react-dom 19.
