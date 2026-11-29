---
"@ghub/tack": minor
---

`InboxItem` with `role="button"` is a button in a plain list: `selected` is read as pressed (`aria-pressed`), it takes focus, and it carries no `aria-selected`, so a control such as a checkbox can stand beside the card, which an option inside a listbox cannot hold. Without a role it is an option as before.
