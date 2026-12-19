---
'@webnubs/editor': minor
---

The editor now edits a whole asset in one place: every widget in it, children and grandchildren
included. This replaces the one-widget props, so a host page needs changing.

- **New props:** `content` (`{widgets, metadata?}`, read once; give the component a new `key` to
  open another asset), `widgetTypes` (`[{module, name, package, container}]`), `loadWidget(module)`
  (the module facts, the authoring file URLs and the theme inputs for one widget type), `preview`
  (`{origins, manifest, tokens?, contentInstanceId?}`, covering every type an author may add),
  `problems` (pointers are whole-document, `/widgets/3/config/title`).
- **Removed props:** `widget`, `module`, `files`, `tokens`.
- **Events:** `content` hands back the whole document after each edit.
- **`check()`** checks every widget, the structure and each container's agreement with its slots,
  and answers `{ok: true, content}` or a refusal naming the widget and the field, which it opens
  and focuses. Each refused field is listed once, by its label.
- A container's children are made in place under its slot fields; a child that is itself a
  container opens a level down, with a breadcrumb. A container's Children settings set its
  Scoring, Skipped and "Require answers to continue".
