---
'@webnubs/editor': minor
---

Empty content (`{widgets: []}`) opens on "Choose a widget to start with", a button for each type in `widgetTypes`. Choosing one opens its settings, and until something is filled in, "Choose a different widget" goes back. Before, it opened on an empty list with no way to add the first widget. `check()` refuses content that is still empty, with the reason `empty`.

An `http` address is refused with a sentence that says what to do: it has to use `https`, even while testing on your own machine.
