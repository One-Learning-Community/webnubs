# Notes on the author's catalog

Why `en.json`'s strings read as they do. These lived in the catalog as `//` keys until the kit's
checks refused comment keys: a host installs every key in a catalog as an entry. One section per
note, in the catalog's order.

## The catalog

The Rating's own FIELD catalog (FORM-028): every string an AUTHOR reads in the studio, shipped beside form-schema.json and covered by the install manifest's hashes on the same terms (FORM-029). It is NOT the runtime catalog at ../src/messages/en.json, which holds the strings a LEARNER reads. FORM-039 keeps the two stores separate, and a translator localising this widget's editor under SCHEMA-04 touches THIS file and nothing else. SEVEN catalogs exist as this file is written — the MCQ's two, the Flashcard's two, the viewer's chrome, the studio's chrome, and this one — and phase 05.3 takes that to twelve, because each of its three widgets ships a field catalog and a runtime catalog. The count is written out rather than transcribed from the Flashcard's 'six' because that number was true when it was written and is not now; a copied count is the one line in a copied file that rots without anybody editing it. Conflating any two of them produces a surface half in one language, which is a defect nobody notices because every individual string is correct. It exists rather than being left to FORM-031's third tier because a widget that ships no catalog renders every label as its own key: correct behaviour, and not what a demonstration should show.

## Identity

The identifier the telemetry payload is grouped by. It has a label AND a description, which is where this widget departs from the Flashcard's per-card identifier — that one is a box an author should mostly leave alone, and this one is the key their whole report is aggregated on. An author who leaves it at a default and reuses the widget has two questions reporting as one, and the place to tell them so is here rather than in a $comment only a reviewer reads.

## Prompt

The question itself, in the block Markdown tier. THE DESCRIPTION NAMES THE TIER'S CAPABILITY AND NOT ITS RESTRICTIONS, on the Flashcard's front-face reasoning inverted: there, the inline tier flattens and the copy must not call that a failure; here nothing is flattened, so there is nothing to soften and the honest description is the short one. It says 'raw HTML is not accepted' for the same reason the Flashcard's back face does — an author pasting from a word processor is the case this sentence exists for.

## Points

The scale itself, as a repeat group. THE DESCRIPTION SAYS 'AT LEAST TWO' AND DELIBERATELY MENTIONS NO UPPER BOUND: none is declared, and a description hinting at one would be a limit an author obeys and nothing enforces — the Flashcard's deck comment states that rule and it applies unchanged. It also does not recommend five points or seven. Both are defended in the survey literature and neither is normative, so a number here would be this project's editorial preference wearing the costume of guidance.

## Point

The two halves of one point, and the reason they are two rather than one. THE HELP TEXT ON THE LABEL EXPLAINS THAT RENAMING IS SAFE, because that is the question an author actually has — they want to fix a typo in 'Strongy agree' on a survey that has already been answered, and the honest answer is that it changes nothing about the responses already collected. Saying so here is what stops them from creating a new question to be safe, which is the action that really would split their report in two.
