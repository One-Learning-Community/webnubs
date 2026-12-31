---
'@webnubs/content-validate': patch
'@webnubs/studio-editor': patch
---

An `http` address in a link, asset or Markdown field is refused with a sentence that says what to do: it has to use `https`, even while testing on your own machine. What is refused has not changed. The studio's catalog gains `studio.asset.start`, `studio.asset.start.again` and `studio.asset.start.none`, for an editor opened on empty content.
