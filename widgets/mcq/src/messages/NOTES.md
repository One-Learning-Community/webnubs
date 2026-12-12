# Notes on the learner's catalog

Why `en.json`'s strings read as they do. These lived in the catalog as `//` keys until the kit's
checks refused comment keys: a host installs every key in a catalog as an entry. One section per
note, in the catalog's order.

## The catalog

The widget's own RUNTIME catalog: every string a LEARNER reads, from UI-SPEC's Copywriting Contract. It is not the field catalog at ../../authoring/en.json, which holds the strings an AUTHOR reads in the studio and which a translator localising the editor works from. Four catalogs exist across this project — this one, the viewer's chrome, the studio's chrome, and this widget's field catalog — and conflating any two produces a surface half in one language. Two strings that look like they belong here deliberately do not: the over-budget notice is VIEWER chrome (UI-SPEC E6, rendered in the viewer's own node tree by the allocator that measured the overflow), and the host-absent diagnostic belongs to @webnubs/widget-base (E7 — the failure being reported is that the viewer never booted, so the viewer is by definition not there to render it).

## Cta

UI-SPEC E4. Submit is always enabled: a disabled control cannot take focus and announces nothing about why it is disabled.

## Empty

UI-SPEC E1/E2 `empty`. Zero options is a schema violation caught at author time, so a learner should never see this — but content reaches a renderer by routes that never passed an install gate, and the alternative to this state is an empty fieldset. C-1: the fault is named and it is not the learner's.

## Error

UI-SPEC E1/E2 `error`. A partial question is never rendered — a learner answering three of five options that happened to parse would be scored against a question nobody wrote. C-1 again, and it is why this says 'not a problem with your work': the learner may have been mid-attempt. The hash-mismatch wording in the Copywriting Contract's Error state row is the VIEWER's, rendered at the mount point when a module is refused before it runs (UI-SPEC M-2); this widget cannot render that string because in that case this widget was never loaded.

## Attempts

Omitted entirely when attempts are unlimited — never 'Attempt 2 of ∞'. The final-attempt line renders BEFORE the last submit, not after it, because after it the information is useless.

## Score

Plural-aware keys selected by Intl.PluralRules, never `n === 1 ? a : b`. English has two categories and the tempting comparison is correct here and wrong in most of the languages this exists to serve — Welsh has six, Arabic six, Polish four — and wrong SILENTLY. The category is chosen on the total, which is the noun the sentence is about.

## Verdict

UI-SPEC C-4: the verdict never editorialises. Not 'Well done!' and not 'Nice try' — a widget that congratulates cannot be localised without a tone decision in every language, and a learner who failed does not want a compliment. Range feedback is where an author says something warmer, in the author's own words.

## Markers

UI-SPEC C-3: per-option state is carried by VISIBLE TEXT beside the glyph, never by an aria-label and never by colour alone. An aria-label standing in for absent visible text is invisible to sighted learners and is the standard way a marker ends up untranslated. The third is the one implementations forget and the one a learner most needs.

## Confirm

Shown ONLY under the `latest` score policy, where a retry can lower a score the learner already has. Under the `highest` default a retry is not destructive and there is no confirmation at all.

## Diagnostic

The two console lines an operator reads, written by the base through these keys. Not learner text, and not shown on the page.
