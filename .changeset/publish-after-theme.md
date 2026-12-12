---
'@webnubs/studio-editor': patch
---

The Publish bar comes after the Theme section, so it follows everything a publish sends. It sits
outside the form, as the Theme section must, and its button submits the form through the `form`
attribute.

The form, the Theme section and the Publish bar share one column, as wide as the page allows up
to the form's measure, so their edges meet.

On a wide page the preview spans every row of the form's column, and only a last, empty row grows
to its height, so a tall preview no longer pushes Publish down past it.
