---
'@webnubs/editor': minor
'@webnubs/host-runtime': minor
---

A widget can ship its own editor control. When `loadWidget` answers with `files.authoring`, the
address of the widget's installed authoring module, the editor imports it (same origin only) and
registers the classes its `customFields` export holds for the widget's `customFieldTags`. A custom
field's element is also given the widget's whole config (`config`) and its own JSON Pointer in it
(`path`), so a control inside a repeated item can see the rest of the form.

The host runtime announces protocol revision `0.10.0-draft`.
