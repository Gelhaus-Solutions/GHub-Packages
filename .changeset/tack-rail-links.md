---
"@ghub/tack": minor
---

`Rail` takes `renderLink`, which draws each destination's link (its `href`, class, `aria-current` and label) with a router's own link such as Next's `Link`, so a destination is reached without a full load; without it a plain `<a>` as before. Its `search` now takes every search field attribute and passes them to the jump field's input, so an app can wire it (`name` and `form` for a form elsewhere, or `value`, `onChange` and `onKeyDown`); `placeholder` and `kbd` work as before.
