---
'@webnubs/widget-base': minor
'@webnubs/widget-container': patch
'@webnubs/widget-fill-blanks': patch
'@webnubs/widget-flashcard': patch
'@webnubs/widget-matching': patch
'@webnubs/widget-mcq': patch
'@webnubs/widget-ordering': patch
'@webnubs/widget-rating': patch
'@webnubs/widget-short-answer': patch
'@webnubs/widget-true-false': patch
---

Raised contrast keeps the page's theme. widget-base adds `preferenceClasses` and
`preferenceStyleSheet`, a shared Lit-free stylesheet for the pushed preferences; the widgets
use it instead of writing inline styles. A theme can tune raised contrast with
`--wn-contrast-more-fg`, `-surface`, `-accent` and `-danger`.
