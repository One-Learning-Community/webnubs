# Notes on the learner's catalog

Why `en.json`'s strings read as they do. These lived in the catalog as `//` keys until the kit's
checks refused comment keys: a host installs every key in a catalog as an entry. One section per
note, in the catalog's order.

## The catalog

The Container's own RUNTIME catalog: every string a LEARNER reads. It is NOT the field catalog at ../../authoring/en.json, which holds the strings an AUTHOR reads in the studio and which a translator localising the editor works from (FORM-028, FORM-029, FORM-039). TWELVE catalogs existed before this package and it takes the count to FOURTEEN. The figure was COUNTED on disk when this file was written rather than transcribed from the design contract, on the Ordering's instruction and for its reason — a copied count is the one line in a copied file that rots without anybody editing it. The command was `find packages widgets -not -path '*/node_modules/*' -not -path '*/test/*' -not -path '*/dist/*' -path '*/i18n/*' \( -name 'en.json' -o -name 'chrome-en.js' \) | wc -l`, which returned 12 before these two files and 14 after. Conflating any two of these stores produces a surface half in one language, which is a defect nobody notices because every individual string is correct.

THIS CATALOG OPENS WITH THE BARE `//` KEY AND ITS AUTHOR-FACING TWIN DELIBERATELY DOES NOT. The two stores are asserted DISJOINT BY KEY — a check that takes the intersection of the two key sets and requires it to be empty — and a comment key present in both files is the one key that would make that check impossible to write. Every sibling pair in this line shares `//` and would fail the same assertion, which is recorded in this plan's summary rather than fixed from here. The author catalog therefore opens with `//author`, and the argument is in that file.

## Controls

THE TWO STEP CONTROLS, NAMED IN FULL AS VISIBLE TEXT (UI-SPEC CW-1). Not `Back`, not `Next`, not an arrow glyph, and never a bare label rescued by an `aria-label` — `04-UI-SPEC.md` C-3 forbids an `aria-label` standing in for absent visible text, and the reason bites hardest on a navigation control: a learner tabbing into an unfamiliar activity who hears `Next` has been told the direction and not the unit. The visible text IS the accessible name, so the two cannot drift, and there is no second key here for a name — a `.label`/`.name` pair like the Ordering's move controls exists there because a move control has to say WHICH item it moves, and a step control has exactly one thing it can do.

NEITHER CONTROL IS EVER DISABLED, which is why neither has a disabled-state string and why none will be added. See src/index.js's numbered header for the argument and the user ratification it rests on.

## Position

THE STATUS LINE. `container.step.position` is a BARE key rather than a `.one`/`.other` pair, which is the Copywriting Contract's own table and is transcribed rather than improved on. CW-6 is nonetheless honoured at the RESOLUTION SITE: src/index.js resolves this key WITH a count, so the resolver tries `container.step.position.one` and `container.step.position.other` before falling through to the bare key. English needs neither and supplies neither; a locale whose grammar makes `Step 1 of 1` disagree with `Step 2 of 5` adds the two rows and needs no code change. A key that could only ever be resolved without a count would have made that a code change in twelve languages' time.

`container.step.locked` IS A WORD AND NOT A SENTENCE, and it is rendered as visible text beside the position rather than as a colour, a filled dot, an icon or an `aria-label` (WCAG 1.4.1, UI-SPEC GT-4). It is NOT an error and does not take the destructive colour: a locked step is content behaving exactly as its author specified, and colouring it red would tell a learner something went wrong when nothing did. IT SAYS NOTHING ABOUT WHY. GT-3 keeps the condition, the sibling awaited, the aspect and its value off the container's surface entirely — `CONTAINER-019`'s rationale calls that leak worse than the direct element access `CONTAINER-017` forbids, worse because it is sanctioned — so there is deliberately no `container.step.locked.reason` here and there must not be one.

## Score

THE RUNNING AGGREGATE, IN TWO KEYS RATHER THAN ONE, AND THE SPLIT IS THE CONTRACT'S. `container.score.label` is the words and `container.score.value` is the number with its unit; the element renders the two in sequence. Splitting them is what lets a translator move the number without touching the frame and what keeps `%` — which is not a universal symbol — in a translatable string rather than as a literal in a template.

THERE IS NO KEY FOR AN ABSENT SCORE, AND THE ABSENCE OF THE KEY IS THE FEATURE (AG-3). No `Not scored yet`, no em dash, no `0%`. When the host has pushed no score the readout is not rendered at all — no element and no reserved space — so there is nothing here for that state to resolve. An em dash is a value a learner reads as a value of unknown provenance, and a reserved empty box is a score that has not arrived yet rather than one that does not exist. A translator who notices the gap is reading the decision correctly.

AND THERE IS NO VERDICT KEY. No `Passed`, no `Well done`, no threshold, no band (AG-6, C-4). A container that said `Passed` would be reporting a judgement about a number it did not compute, against a threshold no `CONTAINER` requirement declares.

## Announce

THE ANNOUNCEMENTS, ENQUEUED THROUGH THE HOST'S SINGLE LIVE REGION (A11Y-005, A11Y-007). This widget owns no region and creates none; there is no `aria-live` and no role with implicit live semantics anywhere in the package. ONE ANNOUNCEMENT PER TASK, so each family below is one WHOLE SENTENCE and never a fragment the element concatenates.

FOUR PLURAL FAMILIES AND TWO BARE KEYS, and the split follows what is being counted. The step families count `{total}` — the noun the sentence is counting — through `Intl.PluralRules`, never through a comparison with one: `n === 1 ? a : b` is right in English and wrong in most of the languages this exists to serve, and it is wrong SILENTLY. The two refusal strings are the Copywriting Contract's bare keys and are transcribed as it wrote them; they too are resolved with a count at the call site, so a locale may add `.one`/`.other` rows without a code change.

THE POSITION AND THE TOTAL ARE IN EVERY SENTENCE BECAUSE THEY ARE OTHERWISE UNAVAILABLE. Focus lands inside the child before the announcement is written (A11Y-008), so the learner's assistive technology reads the CHILD's accessible name — which is exactly why this announcement is not redundant with it.

A REFUSED MOVE IS ANNOUNCED RATHER THAN SILENT, which is `A11Y-015`'s rationale applied outside its scope and the reason neither control is disabled. What that rationale objects to is the silence; a control that refuses without saying so is a puzzle rather than a signal.

`container.announce.step.unlabelled.locked` IS AUTHOR-ADDED AND IS THE ONE KEY FAMILY HERE THAT THE COPYWRITING CONTRACT DOES NOT LIST. Its table gives `.step`, `.step.unlabelled` and `.step.locked` and stops, which leaves the fourth combination — an unlabelled slot that is also unavailable — with no string. Resolving it through `.step.locked` would render `Step 2 of 5: . Locked.` or leave `{label}` standing on screen; resolving it through `.step.unlabelled` would drop the word `Locked` from the announcement entirely, which is AN-2 unmet in exactly the case a learner most needs it. Adding the family is additive and reversible; the alternative was a silent accessibility loss. Recorded as a departure in this plan's summary rather than slipped in.

## Empty

UI-SPEC E1 `empty`, and it REPLACES THE WHOLE LAYOUT rather than sitting inside it. No chrome band around nothing, no controls over an empty box: a container rendering half a frame beside a warning is an activity nobody published, which is `04-UI-SPEC.md` L-0's reasoning as the Ordering's notices already apply it. `content-validate` and the host both refuse a container claiming an unknown `widgetId` before this can arise from a broken reference (D-03, D-04), so a learner reaching this state is reading about content that was published empty rather than content that failed to load — and the two sentences say different things for that reason. C-1: the fault is named and it is not the learner's.

## Error

UI-SPEC E5 `error`: the container's own refusal, rendered when the structure it was handed is not one it can lay out at all — a slot list that is not a list, or a place in it with no usable identifier. It is NOT the notice a learner sees when a CHILD fails: that is the viewer's M-2 surface at the child's own mount point inside the slot, the container renders normally around it, and it does not renumber (SL-3). Nor is it the notice for a structurally refused container, which is never mounted and renders nothing of its own (CW-8). C-2: the consequence — `it has not been shown` — is stated before the cause.
