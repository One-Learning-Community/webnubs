# `@webnubs/workbench` (private)

A local page for widget developers. Run it from a widget's folder:

```sh
pnpm workbench
```

It prints an address on `127.0.0.1`. The page has two tabs.

- **Form** builds the widget's settings: the fields an author fills in, their types and rules,
  and their labels and help text in every locale, side by side, with missing ones marked. The
  checks a host runs at install time run as you type, and the authoring form an author will get
  is drawn beside the fields by `@webnubs/studio-editor` itself.
- **Variations** keeps Storybook-style variations of the widget. Choose one and the real widget
  boots in the reference viewer with that config, under the language, theme, contrast, motion and
  width you set. Use the widget, then **Save as a variation** to keep its config and the state it
  saved, so the variation opens answered. The log shows what the widget reported.

## It writes plain files, and only three kinds

| File                      | What it holds                                                    |
| ------------------------- | ---------------------------------------------------------------- |
| `form-schema.json`        | the settings form                                                |
| `authoring/<locale>.json` | the labels and help text, one file per locale                    |
| `examples/<id>.json`      | one variation: `{label, config, savedState?, expect?, credits?}` |

Every one of them can be written by hand, and a widget needs nothing of the workbench to pass
conformance. The files are the source of truth: edit them in your editor and the page follows;
edit on the page and the files change, one value at a time, with the rest of each file (its
formatting, its `$comment`s, keywords the workbench has no control for) left exactly as written.
If a file changes on disk while the page has an unsaved edit, the disk wins and the page says
so. A file that is not valid JSON is never written over.

`examples/` is shared: the gallery shows a widget's examples, grout-host seeds its demos from
them, and the kit's checks grade the widget with `examples/default.json`.

## What it does when

- **An edit breaks variations** that fitted before it (a renamed or removed field, a narrower
  rule), the edit goes through, each broken variation is marked, and the top bar warns that
  content already written for the widget may break the same way: bump `configVersion` and add a
  migration (`packages/migrate/README.md`).
- **The widget's source changes**, it is rebuilt with its own `vite.config.js` and installed the
  way the gallery installs widgets, each build at its own address. A build that fails is shown,
  and the last good one keeps running.
- **A variation's saved state** is one the widget no longer accepts: the widget discards it, as
  the protocol says, and the log and the list say so.

## Not yet

Widget tokens (the toolbar keeps a slot for them), README and custom-elements.json text
generated from the schema, the learner-facing `src/messages/`, running tests and conformance
from the page, and the container widget. A `custom` field shows the studio's placeholder in the
author's form.

## Tests

`pnpm vitest run --project=node apps/workbench` for the model and the server;
`pnpm --filter @webnubs/workbench test:e2e` for the page, against a scratch copy of a widget.
