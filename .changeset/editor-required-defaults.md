---
'@webnubs/editor': patch
---

A required field that has a default now starts with it. Before, the editor left it empty and the save was refused with "This is required." This happens when a widget or a list item is added, and when stored content that lacks the field is opened. Optional fields with a default still start as "Not set", and a value an author clears stays cleared.
