---
'@webnubs/widget-container': patch
'@webnubs/widget-fill-blanks': patch
'@webnubs/widget-flashcard': patch
'@webnubs/widget-matching': patch
'@webnubs/widget-mcq': patch
'@webnubs/widget-ordering': patch
'@webnubs/widget-rating': patch
'@webnubs/widget-short-answer': patch
'@webnubs/widget-true-false': patch
'@webnubs/widget-true-false-solid': patch
'@webnubs/nub-kit': patch
---

Each widget, and both nub-kit templates, now ships a `grout.json` distribution descriptor (MODULE-033) and lists it in `files`, so a packed tarball installs through a host's registry.
