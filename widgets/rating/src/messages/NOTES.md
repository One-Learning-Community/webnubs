# Notes on the learner's catalog

Why `en.json`'s strings read as they do. These lived in the catalog as `//` keys until the kit's
checks refused comment keys: a host installs every key in a catalog as an entry. One section per
note, in the catalog's order.

## The catalog

The Rating's own RUNTIME catalog: every string a LEARNER reads. It is NOT the field catalog at ../../authoring/en.json, which holds the strings an AUTHOR reads in the studio and which a translator localising the editor works from (FORM-028, FORM-029, FORM-039). SEVEN catalogs exist as this file is written — the MCQ's two, the Flashcard's two, the viewer's chrome, the studio's chrome, and this widget's field catalog — and phase 05.3 takes that to twelve. The count is written out rather than transcribed from the Flashcard's 'six', which was true when it was written and is not now. Conflating any two of them produces a surface half in one language, which is a defect nobody notices because every individual string is correct. THIS CATALOG IS DELIBERATELY SHORT, AND THE SHORTNESS IS THE WIDGET: almost everything a learner reads on a rating scale is the AUTHOR'S — the prompt and every point's label come from content and are never localised by this bundle, because translating 'Strongly agree' into a language the author did not write the question in would produce a scale whose points disagree with its question. What remains here is the chrome around that content: the two notices, and the announcement of a choice.

## Error

UI-SPEC E5 `error`. A partial scale is never rendered — a learner offered the three of five points that happened to validate is answering a different question from the one that was published, and unlike a truncated deck that failure is INVISIBLE to them: a five-point scale missing its top two points looks exactly like a three-point scale somebody meant to write. That is why this widget renders the notice rather than what it could parse. C-1: the fault is named and it is not the learner's. C-2: the consequence ('it has not been shown') is stated before the cause.

## Empty

UI-SPEC E5 `empty`. Fewer than two points is a schema violation caught at author time, so a learner should never see this — but content reaches a renderer by routes that never passed an install gate, and the alternative to this state is a question with one button or none, which looks to a learner like a control that failed to load rather than content that was never valid. The heading says 'nothing to choose from' rather than 'no scale', because 'scale' is the author's word for it and not the learner's.

## Announcement

UI-SPEC C-6, announced through the HOST's single live region (A11Y-005); this widget creates none. ONE WHOLE SENTENCE PER PLURAL CATEGORY, with the chosen point's label interpolated as a VALUE rather than composed from a second key — the Flashcard's face-name argument does not transfer, because the thing being named here is the AUTHOR'S string and is untranslatable by this bundle in any case, so there is no second translated fragment to get the word order wrong between. What is interpolated is content; what is translated is the frame around it. A11Y-007 forbids two announcements in one task, so this is one call with one string and never a 'chosen' followed by a 'position'.

## Diagnostic

The two console lines an operator reads, written by the base through these keys. Not learner text, and not shown on the page.
