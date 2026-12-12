# Notes on the learner's catalog

Why `en.json`'s strings read as they do. They lived in the catalog as `//` keys until the kit's
checks refused comment keys (a host installs every key as an entry). One section per group, in
the catalog's order; each names the keys it is about by their prefix.

## The catalog

The Flashcard's own RUNTIME catalog: every string a LEARNER reads, transcribed from 05-UI-SPEC's Runtime catalog table. It is NOT the field catalog at ../../authoring/en.json, which holds the strings an AUTHOR reads in the studio and which a translator localising the editor works from (FORM-028, FORM-029, FORM-039). Six catalogs now exist across this project — this one, this widget's field catalog, the MCQ's two, the viewer's chrome and the studio's chrome — and conflating any two produces a surface half in one language, which is a defect nobody notices because every individual string is correct. Two strings that look like they belong here deliberately do not: the over-budget notice is VIEWER chrome (E6, rendered in the viewer's own node tree by the allocator that measured the overflow), and the host-absent diagnostic belongs to @webnubs/widget-base (E7 — the failure being reported is that the viewer never booted, so the viewer is by definition not there to render it). Every key below is written now, before the surfaces that read them exist, so this file is one review rather than five appends.

## Flip

UI-SPEC E2 and C-5. THE LABEL IS A SINGLE CONSTANT ENTRY AND DOES NOT TOGGLE WITH STATE, which is a deliberate reversal of the obvious design. A control labelled 'Show back' while aria-expanded is true is read aloud as 'Show back, expanded, button' — a sentence with two subjects, because the label and the expanded state are two channels for one fact and two channels can contradict. The APG disclosure pattern keeps the label constant and lets aria-expanded carry the state. There is deliberately no flashcard.flip.label.front and no flashcard.flip.label.back; adding one is the change this comment exists to argue against.

## Faces

UI-SPEC C-3: state is carried by VISIBLE TEXT, never by an aria-label and never by colour. 'Front' and 'Back' are rendered text inside the face. An aria-label standing in for absent visible text is invisible to sighted learners and is the standard way a label ends up untranslated — it is the one string a translator's extraction tool never sees.

## Position

UI-SPEC E5 zero-one-many. Plural-aware keys selected by Intl.PluralRules on {total}, never `n === 1 ? a : b`. English has two categories and the tempting comparison is correct here and wrong in most of the languages this exists to serve — Welsh has six, Arabic six, Polish four — and wrong SILENTLY: a reader of that language sees broken grammar and a reader of English never sees it at all. The category is chosen on the TOTAL, which is the noun the sentence is about.

## Navigation

UI-SPEC E3. Both labels name the noun rather than the direction alone: 'Previous' on its own is a word whose object a screen-reader user has to infer from surrounding context that may not be read out.

## Announcements

UI-SPEC C-6, and the reason there are TWO WHOLE SENTENCES here rather than one template plus a face name. Interpolating a translated face name into a translated sentence template is a word-order and agreement bug in most of the languages this exists to serve, and it is a SILENT one — the string renders, it is just wrong. Each entry carries its own plural forms, selected on {total}, for the same reason the position indicator does. DO NOT refactor these into `flashcard.announce.template` plus `flashcard.face.*`: the saving is two lines of JSON and the cost is a sentence no English-speaking reviewer can see is broken. These are announced through the HOST's single live region (A11Y-005); this widget creates none.

## Asset

UI-SPEC E4. The image is optional; this line is what stands in its place when the address is refused by the URL policy or the image does not load. It states what happened and does not guess why.

## Empty

UI-SPEC E5 `empty`. Zero cards is a schema violation caught at author time, so a learner should never see this — but content reaches a renderer by routes that never passed an install gate, and the alternative to this state is an empty card frame, which looks to a learner exactly like a card that failed to load. C-1: the fault is named and it is not the learner's. C-2: the consequence ('nothing to show') is stated before the cause.

## Error

UI-SPEC E5 `error`. A partial deck is never rendered — a learner studying the three of five cards that happened to parse is studying content nobody published. C-1 again, and it is why this says 'not a problem with your work': the learner may have been mid-deck. The hash-mismatch wording in the Copywriting Contract's Error state row is the VIEWER's, rendered at the mount point when a module is refused before it runs (UI-SPEC M-2); this widget cannot render that string because in that case this widget was never loaded. C-2: 'it has not been shown' precedes the packaging fault that caused it.

## Diagnostic

The two console lines an operator reads, written by the base through these keys. Not learner text, and not shown on the page.
