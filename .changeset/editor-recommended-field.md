---
'@webnubs/editor': minor
---

A widget can mark an optional field as recommended (`x-grout.recommended: true`, spec FORM-061 to
FORM-063). While such a field is empty the editor shows "Recommended. You can still save and
publish without it." under it, read with the field and never as an error. Nothing is refused
because of it. The fields that hold one value show it: string, text, both Markdown tiers, url,
asset-ref, number and enum. A boolean, group, repeat, slot or custom field does not. The string is `studio.field.recommended` in the chrome catalog.
