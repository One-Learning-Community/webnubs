---
'@webnubs/widget-mcq': patch
'@webnubs/widget-flashcard': patch
'@webnubs/widget-ordering': patch
'@webnubs/widget-rating': patch
'@webnubs/widget-short-answer': patch
'@webnubs/widget-true-false': patch
'@webnubs/widget-true-false-solid': patch
'@webnubs/widget-fill-blanks': patch
'@webnubs/widget-matching': patch
'@webnubs/widget-container': patch
---

Each widget names itself for hosts (FORM-042): its form schema's root points at a `.name` key in
`authoring/en.json` — Multiple choice, Flashcard, Ordering, Rating, Short answer, True or false,
True or false (Solid), Fill in the blanks, Matching, Container.
