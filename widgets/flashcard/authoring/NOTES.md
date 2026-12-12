# Notes on the author's catalog

Why `en.json`'s strings read as they do. These lived in the catalog as `//` keys until the kit's
checks refused comment keys: a host installs every key in a catalog as an entry. One section per
note, in the catalog's order.

## The catalog

The Flashcard's own FIELD catalog (FORM-028): every string an AUTHOR reads in the studio, shipped beside form-schema.json and covered by the install manifest's hashes on the same terms (FORM-029). It is NOT the runtime catalog at ../src/messages/en.json, which holds the strings a LEARNER reads. FORM-039 keeps the two stores separate, and a translator localising this widget's editor under SCHEMA-04 touches THIS file and nothing else. Six catalogs now exist across this project — this one, this widget's runtime catalog, the MCQ's two, the viewer's chrome and the studio's chrome — and conflating any two produces a surface half in one language, which is a defect nobody notices because every individual string is correct. It exists rather than being left to FORM-031's third tier because a widget that ships no catalog renders every label as its own key: correct behaviour, and not what a demonstration should show.

## Deck

UI-SPEC E6. The deck is the repeat group, and its description says what a card IS rather than how many are allowed, because the count is the schema's business and the shape is the author's. Deliberately no upper bound is mentioned: none is declared, and a description hinting at one would be a limit an author obeys and nothing enforces.

## Identity

The stable per-card identifier. It has a label and no description: it is what learner state is keyed by, so renaming a card's text must not orphan the record of having seen it, and that sentence belongs in the schema's $comment where a reviewer reads it rather than in a help text under a box an author should mostly leave alone.

## Faces

The two Markdown tiers, on the same screen, two rows apart — the first form in this project where an author can watch them behave differently on the same content. THE FRONT'S DESCRIPTION REPORTS WHAT THE INLINE TIER DOES AND NEVER CALLS IT A FAILURE. Phase 3's D-11 made flattening explicitly non-normative and explicitly NOT a verdict: a heading typed here validates, installs, and renders as its own text. So this string does not say 'not allowed', 'invalid' or 'unsupported' — every one of those would contradict the behaviour the author is about to observe, and would send them to fix something that is not broken. Do not tidy it into a prohibition.

## Image

The optional image and the description that stops being optional once it is set. The image's help text says 'already added to this content' because FORM-025 joins the address against the envelope's attribution records — an address for something not in this content has no attribution entry and is refused at load, so an author pasting an arbitrary URL should learn that here rather than from a refusal later. THE DESCRIPTION'S HELP TEXT SAYS 'Needed once an image is set' AND NOT 'Required when…'. `Required` is the studio chrome's own badge, and a description carrying the word too reads as a second, differently-worded badge on one control — the reader then looks for the difference between them, and there is none.
