# Notes on the learner's catalog

Why `en.json`'s strings read as they do. These lived in the catalog as `//` keys until the kit's
checks refused comment keys: a host installs every key in a catalog as an entry. One section per
note, in the catalog's order.

## The catalog

The Short Answer's own RUNTIME catalog: every string a LEARNER reads. It is NOT the field catalog at ../../authoring/en.json, which holds the strings an AUTHOR reads in the studio and which a translator localising the editor works from (FORM-028, FORM-029, FORM-039). EIGHT catalogs existed before this package; it takes the count to ten, and the phase's third widget takes it to twelve. The count was counted on disk rather than transcribed. Conflating any two of these stores produces a surface half in one language, which is a defect nobody notices because every individual string is correct.

## Frame

THIS CATALOG IS LONGER THAN THE RATING'S AND THE REASON IS THE SHAPE OF THE WIDGET RATHER THAN A CHANGE OF POLICY. On a rating scale almost everything a learner reads is the author's — the prompt and every point's label — so the bundle translates only the chrome around content. Here the author supplies ONE string, the question, and everything else on screen is frame: the field's name, the button, the refusal, the heading over the recorded answer. NOTHING IN THIS FILE INTERPOLATES THE LEARNER'S OWN TEXT. The Rating relaxed the 'numbers are values; words are keys' rule once, to put an author's point label inside a translated sentence, and argued it on the ground that the label is untranslatable content with no second translated fragment to disagree with. That argument would carry here too — a learner's answer is even less translatable — and it is declined anyway, because the string that would be interpolated is the one string on this page whose contents the widget did not choose, and a widget that never composes a sentence around it has one fewer place for it to be treated as anything but text.

## Error

UI-SPEC E5 `error`. The question is not rendered at all when the configuration fails the schema: a short-answer widget showing a box with no question is a box a learner will type into, and what they type will be recorded against a question nobody published. C-1: the fault is named and it is not the learner's. C-2: the consequence ('it has not been shown') is stated before the cause.

## Field

The field's ACCESSIBLE NAME, and it is a short frame string rather than the author's question. The question is block-tier Markdown and may be several paragraphs; an accessible name computed from that collapses into one run-on string a screen reader announces on every focus, before every keystroke of guidance. So the name is this, and the question is attached as a DESCRIPTION instead — which is read after the name, once, and is where prose belongs. The visible label is the same string rather than a second one, because a visible label and an accessible name that differ are a WCAG 2.5.3 failure and a speech-input user cannot say the words they can see.

## Submit

UI-SPEC E4. The control is NEVER disabled and never hidden, including before anything is typed — a disabled control cannot take focus and announces nothing about why it is unavailable, which is the standard way a learner using a screen reader gets stuck. What an empty submission does instead is the next entry.

## NeedsAnswer

WHAT AN EMPTY SUBMISSION GETS INSTEAD OF A DISABLED BUTTON. Nothing is recorded and this is shown — rendered visibly beside the field AND passed to the host's announcement service, ONE key used in both places rather than two that can drift into disagreeing about what just happened. It is not a live region: A11Y-005 forbids this widget owning one, which is exactly why the announcement has to go through the host, and it is why a visible message alone would be a message a screen-reader user never hears. It refuses the accusatory register (C-1): it says what to do, not what the learner did wrong.

## Recorded

THE CONFIRMATION SURFACE, AND THE ONE PLACE THE LEARNER'S OWN TEXT IS RENDERED BACK ONTO THE PAGE. The heading is a catalog string; the answer under it is a Lit TEXT binding of exactly what was typed, and it is never a Markdown tier and never a markup path — the argument is in src/index.js next to the code. The confirmation exists rather than the widget silently accepting the answer, because a learner who cannot see that their answer was taken types it again, and TELEMETRY-025 forbids a host tidying the second one away.

## Announcement

UI-SPEC C-6, announced through the HOST's single live region (A11Y-005); this widget creates none. A11Y-007 forbids two announcements in one task, so this is one call with one string. It says that the answer was recorded and DOES NOT REPEAT THE ANSWER: a screen-reader user has the text in the field they just typed it into, and re-speaking it would be the widget composing a sentence around the one string on the page whose contents it did not choose.

## Diagnostic

The two console lines an operator reads, written by the base through these keys. Not learner text, and not shown on the page.
