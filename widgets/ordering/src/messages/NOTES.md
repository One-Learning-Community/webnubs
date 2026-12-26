# Notes on the learner's catalog

Why `en.json`'s strings read as they do. These lived in the catalog as `//` keys until the kit's
checks refused comment keys: a host installs every key in a catalog as an entry. One section per
note, in the catalog's order.

## The catalog

The Ordering's own RUNTIME catalog: every string a LEARNER reads. It is NOT the field catalog at ../../authoring/en.json, which holds the strings an AUTHOR reads in the studio and which a translator localising the editor works from (FORM-028, FORM-029, FORM-039). TEN catalogs existed before this package and it takes the count to TWELVE, which is where the Rating's and the Short Answer's notes both projected this phase would end. The count was counted on disk rather than transcribed. Conflating any two of these stores produces a surface half in one language, which is a defect nobody notices because every individual string is correct.

## Frame

THIS IS THE LONGEST RUNTIME CATALOG IN THE WIDGET LINE, AND THE LENGTH IS THE WIDGET RATHER THAN A CHANGE OF POLICY. On a rating scale nearly everything a learner reads is the author's — the prompt and every point's label — so the bundle translates only the chrome around content. Here the author supplies the question and the item labels, and the widget owns everything a learner ACTS through: the standing instruction, four strings for the move controls, the submit control, the confirmation, and two announcements. Every one of them is a control's name or the result of pressing one, which is why none of them may be a literal in src/index.js — a widget whose move controls were named in code would be a widget nobody could translate without a build.

## Error

UI-SPEC E5 `error`. The list is not rendered at all when the configuration fails the schema, and on this widget that is sharper than on any earlier one. A partial list is INVISIBLY wrong: six steps rendered as the four that happened to validate look exactly like a four-step sequence somebody meant to publish, so the learner arranges them correctly, is graded against a question nobody wrote, and nothing anywhere can say so. C-1: the fault is named and it is not the learner's. C-2: the consequence ('it has not been shown') is stated before the cause.

## Empty

UI-SPEC E5 `empty`. Fewer than two items is a schema violation caught at author time, so a learner should never see this — but content reaches a renderer by routes that never passed an install gate, and the alternative to this state is a single row with move controls that refuse in both directions, which looks to a learner like a control that failed rather than content that was never valid. The heading says 'nothing to put in order' rather than 'no items', because 'items' is the author's word for them and not the learner's.

## Instruction

The standing instruction, rendered above the list because both prior-art families for explicit-move reordering agree on that placement: an instruction discoverable only after the learner has tried something is an instruction for a learner who no longer needs it.

IT DELIBERATELY DOES NOT NAME A KEY. @webnubs/widget-base/keys-reorder also answers to a modifier-qualified vertical arrow, and Choice 6 of that module's header states in terms that the CHORD IS A TECHNIQUE AND NOT NORMATIVE — it may change, and nothing downstream may pin it. A catalog string naming it would be a sentence that goes FALSE the day it changes, and it would go false silently, in twelve languages, while every test still passed. The widget is fully operable without it: every move control is a native button in the platform's own tab order, so a learner using only Tab and Enter can perform every move a learner using the chord can. THE COST IS STATED RATHER THAN HIDDEN — an accelerator nobody is told about is an accelerator nobody uses. If that turns out to matter, the answer is a string DERIVED from the module's exported `handledKeys` rather than a second sentence somebody keeps in step by hand.

## Move

THE MOVE CONTROLS, AND WHY EACH DIRECTION IS TWO KEYS RATHER THAN ONE. The `.label` is what is PRINTED on the control; the `.name` is its ACCESSIBLE NAME, which carries the item as well. Both are needed and neither is redundant. A control printed and named 'Move earlier' is one of six identical controls to a screen-reader user, who is told which direction they are about to move something but never which thing. A control named only 'Move Boil the water earlier' loses the printed words, and WCAG 2.5.3 (Label in Name) then fails for a speech-input user, who says the words they can see and finds nothing.

SO THE ACCESSIBLE NAME CONTAINS THE PRINTED LABEL AS A SUBSTRING, WHICH IS EXACTLY WHAT 2.5.3 REQUIRES, AND THE CONTAINMENT IS ASSERTED IN test/browser/element.test.js RATHER THAN TRUSTED HERE. It is a property of these strings that a translator can break without touching a line of code, and it is invisible in review: 'Déplacer vers le haut' and 'Vers le haut : {label}' are both perfectly good French and together they are a 2.5.3 failure. The element composes nothing — it resolves one key for the printed words and one for the name — so the containment lives in the catalog, which is where the test looks for it.

The item's label is interpolated as a VALUE rather than composed from a second key, on the Rating's argument for its point labels: what is interpolated is the AUTHOR'S content, untranslatable by this bundle, so there is no second translated fragment for the frame to disagree with in word order or agreement.

## Submit

UI-SPEC E4. The control is NEVER disabled and never hidden, including before the learner has moved anything — a disabled control cannot take focus and announces nothing about why it is unavailable, which is the standard way a learner using a screen reader gets stuck. AND AN UNTOUCHED ARRANGEMENT IS A REAL ANSWER HERE RATHER THAN AN EMPTY ONE: the learner is shown a complete list in a definite order, so submitting without moving anything says 'this order is already right', which is a claim the widget scores like any other. There is no counterpart to the Short Answer's empty-submission refusal, because there is no such thing as an empty arrangement.

## Recorded

THE CONFIRMATION, AND ONE KEY USED IN TWO PLACES RATHER THAN TWO THAT CAN DRIFT INTO DISAGREEING ABOUT WHAT JUST HAPPENED — the Short Answer's `needsAnswer` idiom, transferred. It is rendered visibly where the submit control was AND passed to the host's announcement service. It is not a live region: A11Y-005 forbids this widget owning one, which is exactly why the announcement has to go through the host, and it is why a visible message alone would be a message a screen-reader user never hears.

IT SAYS THE ORDER WAS RECORDED AND DELIBERATELY DOES NOT SAY WHETHER IT WAS RIGHT. The widget scores the arrangement and reports the score to the host, and it has nothing authored to SHOW a learner about it: this schema carries no feedback field, so a verdict here would be either a bare number with no explanation or a sentence this bundle invented about the author's question. The MCQ has feedback bands for exactly this reason and this widget has none, so the honest surface is the one that reports what happened rather than what it was worth.

## Announcement

UI-SPEC C-6, announced through the HOST's single live region (A11Y-005); this widget creates none. ONE WHOLE SENTENCE PER PLURAL CATEGORY, and A11Y-007 forbids two announcements in one task — so this is one call with one string and never a 'moved' followed by a 'position'. @webnubs/widget-base/keys-reorder enforces the once-only part structurally: it builds a descriptor, hands it to the formatter the element supplies from this catalog, and passes the single string that comes back to `announce` exactly once.

THE POSITION IS IN THE SENTENCE BECAUSE IT IS THE WHOLE RESULT OF THE ACTION. 'Moved up' tells a learner something happened and leaves them to count rows to find out what; the number is the fact they were after. The plural category is chosen on the TOTAL rather than on the position, because the total is the noun the sentence is counting.

THE REFUSAL IS ANNOUNCED RATHER THAN SILENT, WHICH IS @webnubs/widget-base/keys-reorder's CHOICE 3 AND ITS DEBT TO A11Y-015'S RATIONALE. Nothing wraps and nothing is disabled at the ends, so the only signal a learner gets that a move did not happen is this sentence. ONE STRING COVERS BOTH ENDS: it states the position, which is what distinguishes them, rather than making the widget choose between two near-identical sentences a translator would then keep in step.

## Diagnostic

The two console lines an operator reads, written by the base through these keys. Not learner text, and not shown on the page.
