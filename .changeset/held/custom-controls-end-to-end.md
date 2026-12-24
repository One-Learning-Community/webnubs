---
'@webnubs/studio-editor': minor
'@webnubs/installer': minor
'@webnubs/form-schema': minor
---

Custom editor controls work end to end (spec 0.10.0-draft). A descriptor may carry an `authoring`
member naming the authoring module and the custom field elements it supplies; the installer checks
it. A form schema's custom field names its element in `x-grout.element`, which both checkers now
accept, and require. The studio editor gives a custom field the whole config and its own pointer,
and renders the name the host registered its class under.
