---
'@webnubs/widget-mcq': patch
---

`multipleAnswer` and each option's `correct` default to `false` and are no longer required, so an
author who leaves either box unticked can save. An absent `multipleAnswer` is checked as a
single-answer question (exactly one correct option). Content that already carries explicit values
is unchanged.
