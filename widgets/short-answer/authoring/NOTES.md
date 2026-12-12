# Notes on the author's catalog

Why `en.json`'s strings read as they do. These lived in the catalog as `//` keys until the kit's
checks refused comment keys: a host installs every key in a catalog as an entry. One section per
note, in the catalog's order.

## The catalog

The Short Answer's own FIELD catalog (FORM-028): every string an AUTHOR reads in the studio, shipped beside form-schema.json and covered by the install manifest's hashes on the same terms (FORM-029). It is NOT the runtime catalog at ../src/messages/en.json, which holds the strings a LEARNER reads. FORM-039 keeps the two stores separate, and a translator localising this widget's editor under SCHEMA-04 touches THIS file and nothing else. EIGHT catalogs exist as this file is written — the MCQ's two, the Flashcard's two, the Rating's two, the viewer's chrome and the studio's chrome — and this package takes that to ten, with the phase's third widget taking it to twelve. The count was COUNTED on disk rather than transcribed from the Rating's 'seven', which was true when it was written and is not now; a copied count is the one line in a copied file that rots without anybody editing it. Conflating any two of these stores produces a surface half in one language, which is a defect nobody notices because every individual string is correct. THIS CATALOG IS THE SHORTEST OF THE FOUR WIDGETS', because the widget has two fields, and the reason it has two is argued in form-schema.json's $comment rather than here.

## Identity

The identifier the telemetry payload is grouped by. It carries a description as well as a label — the Rating's departure from the Flashcard's bare per-card identifier, kept for a reason that is stronger here than there. The responses grouped under this key are FREE TEXT, so the key is the only structure a human marker has to work with: an author who leaves it at a default and reuses the widget has two questions' answers arriving in one undifferentiated pile, and no amount of reading the answers afterwards separates them again.

## Prompt

The question itself, in the block Markdown tier. THE DESCRIPTION NAMES THE TIER'S CAPABILITY AND NOT ITS RESTRICTIONS, on the Rating's reasoning: nothing is flattened here, so there is nothing to soften and the honest description is the short one. It says 'raw HTML is not accepted' for the same reason every other Markdown field's does — an author pasting from a word processor is the case that sentence exists for. IT DELIBERATELY SAYS NOTHING ABOUT MARKING OR ABOUT CORRECT ANSWERS, because there is no answer key in this widget and a help string that hinted at one would send an author looking for a field that does not exist. The place that says so is the schema's $comment, which a studio does not render; if that turns out to be where authors ask the question, the answer belongs in a description here and not in a new field.
