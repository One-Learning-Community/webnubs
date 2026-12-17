---
'@webnubs/editor': minor
---

Repeated fields are shorter and easier to keep track of.

- A repeat whose items are big (a Markdown field, an asset, a nested repeat, or more than three
  fields) shows a numbered list of its items, titled from one of their fields, and one item's
  form at a time, headed "Cards: 4 of 8". A row whose item has a problem says "Needs attention",
  and choosing a problem in the "Not saved" list (the editor's own, or one from the host's
  `problems` prop) or in a publish refusal opens the item it names.
- Every other repeat shows one line per item: a grip, the item's number, its fields, and a red
  remove cross at the far right.
- Move up and Move down are replaced by the grip: drag it, or focus it and press Space, the arrow
  keys and Space again. Each step is announced, and a screen reader's click on the grip picks the
  item up. Unsaved edits and any error messages move with the item.
- A checkbox sits beside its label at its own size.
- Wording throughout the form is plainer, and the built files are fully minified (source maps
  unchanged). The licence comments of the libraries bundled into the editor (SortableJS's MIT
  notice among them) are kept in the files.

The editor still needs no `unsafe-inline` or `unsafe-eval`: every rule is in `editor.css`.
