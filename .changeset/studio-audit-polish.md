---
'@webnubs/studio-editor': patch
'@webnubs/editor': patch
---

Visual fixes from an audit of the editor:

- The Theme section starts closed, with its heading as the toggle, so a host's Save button follows
  the form. Colours and fonts show first; sizes, numbers and times sit under "More settings". A
  group holding a value marked not valid stays open. Its inputs and Reset buttons now look like the
  form's. Pass `open` to `ThemeSection` to start it open.
- The Publish button keeps its accent fill. The neutral button rule used to win in the built
  stylesheet.
- Inline Markdown fields start one line tall and use the form's own font. Block Markdown keeps four
  lines and the code font.
- Number fields and choices keep a natural width instead of stretching across the form.
