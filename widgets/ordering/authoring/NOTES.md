# Notes on the author's catalog

Why `en.json`'s strings read as they do. These lived in the catalog as `//` keys until the kit's
checks refused comment keys: a host installs every key in a catalog as an entry. One section per
note, in the catalog's order.

## The catalog

The Ordering's own FIELD catalog (FORM-028): every string an AUTHOR reads in the studio, shipped beside form-schema.json and covered by the install manifest's hashes on the same terms (FORM-029). It is NOT the runtime catalog at ../src/messages/en.json, which holds the strings a LEARNER reads. FORM-039 keeps the two stores separate, and a translator localising this widget's editor under SCHEMA-04 touches THIS file and nothing else. TEN catalogs existed before this package — the MCQ's two, the Flashcard's two, the Rating's two, the Short Answer's two, the viewer's chrome at packages/viewer/src/messages/en.json and the studio's chrome at packages/studio-editor/src/messages/chrome-en.js — and this package takes the count to TWELVE, which is the figure the Rating's and the Short Answer's notes both projected for the end of this phase. The count was COUNTED on disk rather than transcribed, on the Short Answer's instruction and for its reason: a copied count is the one line in a copied file that rots without anybody editing it. Conflating any two of these stores produces a surface half in one language, which is a defect nobody notices because every individual string is correct.

THIS CATALOG CARRIES MORE HELP TEXT THAN ANY WIDGET'S BEFORE IT, AND THE REASON IS A PROPERTY OF THE WIDGET RATHER THAN A CHANGE OF POLICY. On every earlier widget the author's experience of a field and the learner's experience of it agree: the Rating's points appear in the order the author typed, the Flashcard's cards likewise. Here they do not — the author types the CORRECT sequence and the learner is shown its reverse — and an author who does not know that has published a question they have never seen. The schema's $comment argues that decision, and a studio does not render a $comment. So the fact belongs here, in the description of the field it is about.

## Identity

The identifier the telemetry payload is grouped by. It carries a description as well as a label, on the Rating's departure from the Flashcard's bare per-card identifier. The reason is sharper here than on either: this widget has TWO kinds of identifier on one screen — this one, which the whole arrangement is filed under, and the per-item one below, which the learner's response is made of — so an author who confuses them produces a report grouped by a step rather than by a question. The description says which one this is by saying what it does.

## Prompt

The question itself, in the block Markdown tier. THE DESCRIPTION NAMES THE TIER'S CAPABILITY AND NOT ITS RESTRICTIONS, on the Rating's reasoning: nothing is flattened here, so there is nothing to soften and the honest description is the short one. It says 'raw HTML is not accepted' for the same reason every other Markdown field's does — an author pasting from a word processor is the case that sentence exists for. IT DELIBERATELY DOES NOT TELL THE AUTHOR TO EXPLAIN HOW TO REORDER: the widget renders its own standing instruction from its runtime catalog, so an author who writes only the question still ships an operable one, and an author writing in another language is not asked to translate the widget's chrome by hand.

## Items

The list, and the one help string in this repository that has to prevent a specific published mistake rather than describe a field. THE DESCRIPTION SAYS THE ORDER TYPED HERE IS THE CORRECT ANSWER AND THAT THE LEARNER SEES IT REVERSED, in that order, because an author who reads only the first half has learned the more dangerous half. Without it the shape of this field invites exactly one wrong action: an author types the SCRAMBLED order, believing they are laying out what the learner will see, and publishes a question whose answer key is a sequence they made up to look muddled. Nothing downstream can detect that — the arrangement validates, the widget renders, the scores come back, and every learner is graded against nonsense. THE DESCRIPTION ALSO SAYS 'AT LEAST TWO' AND MENTIONS NO UPPER BOUND, because none is declared and a description hinting at one would be a limit an author obeys and nothing enforces. It recommends no length either: how many steps a sequence should have is a pedagogical judgement, and a number here would be this project's editorial preference wearing the costume of guidance.

## Item

The two halves of one item, and the reason they are two rather than one. THE HELP TEXT ON THE LABEL EXPLAINS THAT REWORDING IS SAFE AND THAT RENAMING THE ID IS NOT, which is a pairing no earlier widget's catalog has had to make. On the Rating, changing a point's ID orphans one stored selection. Here it makes every stored arrangement naming that item unreadable, and src/state.js discards such a record WHOLE rather than repairing it — so an author tidying their identifiers between terms clears every learner's saved work, silently, and would have no way to know. Saying it here is what stops that being discovered afterwards.
