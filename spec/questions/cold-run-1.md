# Cold run 1: questions and dispositions

On 2026-12-08 a fresh agent with no access to the source repository installed
`@webnubs/grout-spec` and `@webnubs/conformance` from a local registry and built a
two-bucket sort widget from them. It logged every question it had to work out. Its log
is below as it wrote it, then one disposition per question:

- **spec fixed**: the text now answers it (with the commit).
- **suite fixed**: the conformance suite or its fixtures were wrong or missing something.
- **already clear**: the text answered it; where, and why the agent did or didn't find it.
- **open**: answering it needs a design decision, not a wording fix. Logged for later.

## As asked

### Questions I had to work out

Building `acme-two-bucket-sort` against `@webnubs/grout-spec` (0.4.0-draft) and
`@webnubs/conformance`, both installed from the local registry. Each entry says what I
needed to know, where I looked, and what I decided. "Spec" means the files in
`node_modules/@webnubs/grout-spec/protocol/`. Where the answer came from the suite's code
or its fixtures, not the spec, I say so. Those are the important ones.

### A. Getting started

#### A1. Where do I start reading? The spec is about 460 KB of prose.
- **Looked:** `grout-spec/README.md`, then `requirements.json`.
- **Decided:** I didn't read it all front to back. I filtered `requirements.json` down to
  `target: "widget"`, `normative: true` (about 180 requirements, 25 KB), then read the
  prose of 01 (element contract), 04 (standalone), 05 (telemetry), 06 (state) and 10
  (host channel) in full, and skimmed 03, 07 and 11. `requirements.json` was the most
  useful file in the package. The README never suggests using it this way. It only
  describes it as a generated artefact.

#### A2. The spec README points at files that aren't in the package. Is something missing?
- **Looked:** `grout-spec/README.md` and `package.json` `files`.
- **Found:** the README talks about "this `spec/` directory", links `../LICENSE` (not
  shipped), and lists `coverage.json` / `coverage.schema.json` as artefacts. Neither is
  in the package. The document index says "Documents not yet written are listed without
  a link", but documents 01–09 are unlinked and all of them ship. There's also an empty
  `questions/` directory (only `.gitkeep`) with no explanation.
- **Decided:** treated the README as written for the source repo, not the package.
  Nothing I needed was missing, but a newcomer can't tell that at first.

#### A3. Which version am I implementing? Package `0.0.0`, spec `0.4.0-draft`, reference fixture `0.3.0-draft`.
- **Looked:** `grout-spec/package.json` (0.0.0), every spec header (`0.4.0-draft`), the
  suite's `src/host/minimal-host.js` (`HOST_REVISION = '0.4.0-draft'`), and the
  vanilla reference fixture (`PROTOCOL_REVISION = '0.3.0-draft'`).
- **Decided:** `0.4.0-draft`. CHANNEL-003 says the host announces the spec revision, and
  CHANNEL-004 compares only major and minor, so I copied the reference fixture's regex
  and parser. The spec never says what format a revision string has, so I had to infer
  semver with a pre-release tag. The reference fixture claiming 0.3 under a 0.4 suite
  works, but it's confusing.

#### A4. Do I need to install browsers?
- **Looked:** conformance README.
- **Decided:** yes. I ran `npx playwright install chromium firefox webkit`. The README is
  clear about this.

### B. The module contract

#### B1. What are the exports called? MODULE-011 says "the widget's element class and a suggested tag name" but gives no names.
- **Looked:** grep across the whole spec for `export`, `tagName`, `suggestedTagName`.
  None of them appear. **Answer came from the suite:**
  `conformance/src/host/register.js` (`const { WidgetClass, suggestedTagName } = moduleNamespace`)
  and the error text in `bin/cli.js`, confirmed by the reference fixture.
- **Decided:** `export class WidgetClass extends HTMLElement` and
  `export const suggestedTagName = 'acme-two-bucket-sort'`. **This is a real gap in the
  spec.** A widget written from the spec alone, with something like `export default`
  or `export const tagName`, fails the suite and most hosts. CHANNEL-007 does name its
  export (`capabilities`), so the precedent is there.

#### B2. Lit or plain HTMLElement? Do I need `@webnubs/widget-base`?
- **Looked:** MODULE-001/002/022, STANDALONE-006, the vanilla reference fixture.
- **Decided:** plain `HTMLElement`, with no imports at all. That avoids every
  import-map and substrate question (MODULE-001/022/009 are trivially satisfied).
- **Open question:** STANDALONE-006 ("The default host MUST be distributed in the widget
  base package rather than in a host or viewer implementation", target **widget**)
  can't be read literally by a vanilla widget, because there is no base package. I
  inlined a default host in my module, as the vanilla fixture does. The requirement
  should say something like "in the widget's own distribution or its base package".

#### B3. MODULE-009: "declare every specifier it expects the host to resolve". Declare it where?
- **Looked:** 03 §4. No location, field name or format is given.
- **Decided:** moot here, because my module has no bare imports. A widget that imports
  `lit` wouldn't know where to write this declaration (package.json? manifest? CEM?).

#### B4. How do I ship a registration sidecar, and how does the suite find it?
- **Looked:** STANDALONE-008/009/010, the fixture `register.js`, `bin/cli.js --help`.
- **Decided:** `register.js` imports the main module and calls
  `customElements.define(suggestedTagName, WidgetClass)`. I pass it with `--sidecar`. The
  suite won't find it on its own.

#### B5. The suite reports MODULE-017 as cannot-tell: "both builds rendered identical content".
- **Looked:** suite output, `src/assertions/module-topology.js`, which compares the
  shadow root's `textContent`.
- **Decided:** my build script stamps a `buildVersion` constant and puts it in a CSS
  comment inside the shadow-root `<style>`. That changes `textContent` and the learner
  never sees it. It's a workaround aimed at the grader, and I'm recording it as one.
  The reference fixture shows "build 1.0.0" as visible text instead. Nothing in the
  spec says builds need to differ in how they render.

### C. Talking to the host

#### C1. What is the configuration property called? LIFECYCLE-008 says "setting a property on the element to a JSON value" and stops there.
- **Looked:** spec-wide grep for a property name (02 talks about `widgets[].config` in
  the envelope, not on the element). **Answer came from the suite:**
  `minimal-host.js` `configure(element, config) { element.config = config; }`.
- **Decided:** `element.config`. **This is a spec gap.** By contrast, LIFECYCLE-023 /
  A11Y-010/011 do name `contentLanguage`, `reducedMotion` and `contrast`.

#### C2. What does `connect()` take, and what does each service take? The spec names the services, but gives no arguments for `connect`, `readState` or `writeState`.
- **Looked:** 01 §3 (a table with no signatures), 10 §1–3 (`detail.version`,
  `detail.connect`, the resolved object carries four names, final options arg with
  `AbortSignal`, the success shapes `{ok:true, found, value}` and `{ok:true}`).
  **Answer came from the suite and fixtures:** `minimal-host.js` calls
  `connect({ capabilities, widgetName })`, `readState(scope)`,
  `writeState(scope, value)`, `recordEvent(event)`, `announce(message)`. The fixture
  calls `readState(this.stateScope, { signal })`.
- **Decided:** I copied those signatures exactly. Without the suite source, I couldn't
  have known that `connect` needs `{capabilities}`, or that `readState` needs a scope
  object first. If you call `readState()` with no argument, the suite's host
  destructures `undefined`, throws, and the promise rejects.

#### C3. What is the state "scope", and where does a widget get the content instance id and widget id from?
- **Looked:** ENVELOPE-011/012/013 (all **host** target: the host keys state), 06 §2.
  The vanilla fixture says outright: "The protocol names the two parts and has not yet
  named the mechanism by which a widget learns them, so this reference widget takes
  them from two attributes".
- **Decided:** I copied the fixture and pass
  `{ contentInstanceId: getAttribute('content-instance-id') ?? '', widgetId: getAttribute('widget-id') ?? '' }`.
  I'm not comfortable with it. If the host keys state, the widget shouldn't need to
  pass a key at all. The spec, the suite host and the fixture each assume something
  different here.

#### C4. `recordEvent`: one argument `{verb, payload}`, or two arguments `(verb, payload)`?
- **Looked:** 05 §2 says it accepts "a discriminated union ... discriminated on the
  `verb` property" (one object). The **vanilla reference fixture contradicts this**: it
  calls `recordEvent('item.responded', {...})`. The suite's telemetry probe reads
  `event.verb`, so it agrees with the spec.
- **Decided:** one object, `{ verb, payload }`, as the spec says. The fixture is wrong,
  and a newcomer who copies the fixture (which calls itself "written from the
  specification alone") gets telemetry nobody can read.

#### C5. Does my widget need its own default host, and what should it do about preferences?
- **Looked:** STANDALONE-005 (amended: the default host *delivers* language and
  preferences it can observe, including from media queries), A11Y-012 (a widget MUST
  NOT read media queries), STANDALONE-005's rationale ("binds widgets only").
  `@webnubs/widget-base/src/default-host.js` reads `matchMedia`.
- **Decided:** my inlined default host reads `prefers-reduced-motion` and
  `prefers-contrast`, and sets `contentLanguage` to `''`. It only does this when nobody
  answered discovery and the host hasn't already set the properties. The open question:
  for a vanilla widget, the default host *is* widget code. A literal reading of A11Y-012
  could flag this, and a literal reading of STANDALONE-005 requires it. The spec should
  say which code counts as "host" when the default host lives inside the widget's own
  module.

#### C6. What if `connect()` rejects or resolves to garbage?
- **Looked:** 10 §1 doesn't say. The vanilla fixture handles it as a fourth outcome,
  "unavailable".
- **Decided:** same as the fixture. The widget shows a notice naming the host's revision
  and does not substitute the default host, by analogy with CHANNEL-005.

#### C7. What is the deadline, and how do I implement CHANNEL-014 without the host's help?
- **Looked:** CHANNEL-013/014/015/016.
- **Decided:** I compose `AbortSignal.timeout(5000)` with a per-connection
  `AbortController`, pass it as `{ signal }`, and also race the call against the
  signal myself. That way a host that ignores the signal still settles, to
  `{ok:false, code:'timeout'|'aborted'}`. If the host breaks CHANNEL-015 and rejects,
  I map that to `{ok:false, code:'transport'}`. The spec is clear about this. I
  needed the fixture only to confirm that "the caller's deadline" means "race it
  yourself".

### D. State

#### D1. What does the stored value look like?
- **Looked:** STATE-001 and STATE-020, and checked against
  `@webnubs/protocol-types/schemas/learner-state.schema.json`.
- **Decided:** `{ stateVersion: 1, payload: { placements: {itemId: categoryId}, checked, attemptOpen } }`.
  It stores identifiers only, following the advice in 06 §8.

#### D2. STATE-006: "A widget that discards learner state MUST report the discard to the host." Report it how?
- **Looked:** all of 06, 05 (the telemetry vocabulary is closed at five verbs, and
  none of them is a discard), 01 §3 (the service surface is closed at six), and a
  grep for "discard" across the spec. **None of the services can carry this.**
- **Decided:** **not implemented.** My widget discards unrecognised or uninterpretable
  state and starts clean (STATE-003/004/005), but it has no way to report the discard.
  As far as I can tell, this requirement can't be satisfied under the closed service
  surface. The suite doesn't test it.

#### D3. When the config changes, should stored placements that no longer match be kept?
- **Looked:** LIFECYCLE-011, STATE-004/005.
- **Decided:** placements for items or categories that no longer exist are dropped when
  a new config arrives. A stored record that mentions an unknown item or category is
  thrown away in full, never adopted in part.

#### D4. What happens if the learner acts before a slow state read comes back?
- **Looked:** CHANNEL-021 rationale ("a render path that assumed an answer had already
  arrived").
- **Decided:** the learner's live work wins. A read that arrives after the first
  interaction is ignored. This passed `--hostile`.

#### D5. Should I tell the learner their work is saved?
- **Looked:** LIFECYCLE-020, STATE-019, A11Y-005 (no live regions).
- **Decided:** the widget never says "saved". It shows a plain, non-live line, "Your
  latest answers could not be saved.", only after a write fails.

### E. Telemetry

#### E1. When does an attempt start and end? TELEMETRY-006 says "when a new attempt at its content begins", TELEMETRY-007 says not on connection, and TELEMETRY-028 talks about an attempt "ending".
- **Looked:** 05 §3.1 and §7. Neither defines the end of an attempt.
- **Decided:** an attempt starts on the learner's first placement, or on "Check
  answers" if that comes first. It ends on "Check answers". "Try again" lets the next
  interaction start a new attempt. A restored in-progress attempt doesn't emit
  `attempt.started` again, because I persist an `attemptOpen` flag. A widget with no
  submit step would have no idea when its attempt ends.

#### E2. Which `itemKind` is "put this item in bucket A or B"?
- **Looked:** TELEMETRY-009 (`choice`, `text-entry`, `numeric`, `matching`, `ordering`,
  `rating`, `other`).
- **Decided:** `matching` (item → category), with `response` set to the category id and
  `judgement` set to `correct` or `incorrect`. `choice` was also arguable. The spec says
  kinds describe "the shape of the interaction" but gives no example for
  categorisation.

#### E3. If the learner checks with some items unsorted, is the result complete?
- **Looked:** TELEMETRY-013/028/037.
- **Decided:** `item.responded` is sent only for placed items. Unplaced items count as
  wrong in the score. If nothing was placed, the widget sends
  `result.scored {score:0, complete:false}` (TELEMETRY-028). Otherwise it sends
  `{score: correct/total, complete:true}`.

### F. Accessibility and interaction

#### F1. Which keyboard pattern fits a two-bucket sort?
- **Looked:** 07 §5. It has three patterns: single-answer selection, multiple-answer,
  and learner-arranged list.
- **Decided:** each item is a single-answer selection between the two categories, built
  as `role="radiogroup"` with two `role="radio"` and a roving tabindex. Arrows wrap
  (A11Y-015), Home/End go to first/last (A11Y-016/017), Space/Enter select, and
  arrowing selects as it moves, like native radios. Choosing a category moves the card
  into that bucket's column, and focus follows to the same radio in the moved card. I
  ruled out the learner-arranged-list pattern (§5.2), because order isn't the answer
  here. For pointer users, clicking a category works, and so does dragging a card onto
  a bucket (HTML5 drag and drop). The spec has no pattern for "move an item between
  containers", so I'd value a note confirming that the selection pattern is right for
  categorisation.

#### F2. Does `focus()` need to return true for an unconfigured widget?
- **Looked:** FOCUS-001/002/005.
- **Decided:** no config, or an invalid one, counts as "not yet hydrated / no focusable
  content", so `focus()` returns `false`. It also returns `false` when the element is
  disconnected or has no client rects (hidden). Otherwise it focuses the first item's
  tab stop and returns `shadowRoot.activeElement === target`.

#### F3. Where do UI strings like "Check answers" come from, and in which language?
- **Looked:** A11Y-010 (`contentLanguage`), 11 §12 (catalogs are for *form-schema*
  labels, i.e. the editor, not the widget's runtime UI).
- **Decided:** the widget's own UI strings are English and hard-coded. `contentLanguage`
  is applied as `lang` on the root wrapper so authored text gets the right language.
  The spec has no mechanism for translating a widget's own chrome at runtime.

### G. The suite

#### G1. Why are most of my requirements "cannot tell" even though the widget works?
- **Looked:** `src/index.js` around `runProtocolSuite`, which says "NO CONFIGURATION IS
  PASSED", plus the README.
- **Found:** **the suite never gives a leaf widget a configuration.** Following
  LIFECYCLE-010, my widget shows nothing interactive until it has one. So the suite
  sees a single paragraph ("waiting for its content"). The accessibility tier then
  reports `A11Y-020: cannot tell` ("21 nodes, at or below the floor of 21"), the
  telemetry probe finds "no button ... so no interaction path was exercised", and none
  of the keyboard-model requirements (A11Y-013–017) are checked at all. There's no
  flag or environment variable to supply a config, except container mode, which is
  only for containers.
- **Decided:** I didn't break LIFECYCLE-010 to put demo content in front of the grader.
  Instead I wrote `scripts/selftest.mjs`. It mounts the widget with
  `examples/fruit-or-vegetable.json` under a small in-page host in Chromium, Firefox
  and WebKit, and checks the keyboard model, click and drag placement, telemetry
  sequence and score, state round-trip, retry, in-place config replacement, and axe
  in three states. It passes in all three engines (`ALL OK`). **The suite's green run
  says nothing about the sorting UI.** A widget that obeys LIFECYCLE-010 can't be
  graded on its real interface, and that undercuts "a green suite run" as the
  third-party proof.

#### G2. Do I need `--compare`, `--hostile`, `--isolated`?
- **Looked:** conformance README, `--help`.
- **Decided:** used all of them, plus `--sidecar` and `--earl`. Without them, CHANNEL-020
  / CHANNEL-021 / MODULE-017 / STANDALONE-008 report cannot-tell. `--compare` has to
  point at a second pinned build in a sibling directory, so the build script writes
  `dist/1.0.0/` and `dist/1.0.1/`.

#### G3. Several identifiers show as "not separately evaluated" even though they're plainly satisfied (MODULE-012/013 with `acme-`, CHANNEL-008).
- **Looked:** suite output text.
- **Decided:** left alone. They're cannot-tell, not fail. A third party reading the
  report might think they had something left to fix.

#### G4. Is there a meta-schema for `form-schema.json`?
- **Looked:** `@webnubs/protocol-types/schemas/` holds only the envelope, learner-state
  and telemetry schemas.
- **Decided:** I validated `form-schema.json` against the plain JSON Schema 2020-12
  meta-schema with Ajv (FORM-005) and grepped it for the banned keywords
  (FORM-019/041). Nothing checks the `x-grout` vocabulary (FORM-006–013) by machine.

### H. Editor artefacts (optional, done anyway)

#### H1. Do I need `form-schema.json`, catalogs and `custom-elements.json`?
- **Looked:** FORM-001/028 ("a widget distribution that offers an editor MUST ...").
- **Decided:** shipped them (`dist/<v>/form-schema.json`, `catalogs/en.json`,
  `custom-elements.json`) because it was cheap. The spec never defines
  `custom-elements.json`. It's the community Custom Elements Manifest, assumed rather
  than referenced, so I hand-wrote a minimal one. Catalog file naming and location
  aren't specified, so I picked `catalogs/<locale>.json`.

#### H2. Does the root object of the form schema need `x-grout`? Is it "a subschema that renders as a field"?
- **Looked:** FORM-008/010.
- **Decided:** I gave it `field: "group"` and a label, to be safe. The spec doesn't
  say.

#### H3. How do I say "an item's `category` must be one of the category ids defined in this same config"?
- **Looked:** 11 §5, §7, §8. `pattern` is banned, `$dynamicRef` is banned, and the
  value set is authored at the same time, so `enum` can't express it.
- **Decided:** it can't be expressed. `category` is a plain `string` field. The widget
  rejects a config whose items name an unknown category and shows a non-interactive
  "content is incomplete" notice. That breaks FORM-026's spirit (one validity verdict
  at author time and render time), because the editor will accept content the widget
  then refuses. A cross-reference field type, or `custom`, would be needed to close
  this.

### I. Things I couldn't settle

- **STATE-006** (report a discard): there's no channel for it. Not implemented.
- **The state scope** (C3): copied from the fixture, not from the spec.
- **STANDALONE-006 vs a vanilla widget** (B2) and **A11Y-012 vs an inlined default host
  reading media queries** (C5): implemented as the reference fixture and widget-base
  do. A strict reader of the spec could flag either one.

## Dispositions

- **A1** spec fixed (`e356f9e`): the README has a section for widget authors, starting from `requirements.json` filtered to widget targets.
- **A2** spec fixed (`e356f9e`): the README speaks to a package reader, links every document, says the coverage files stay in the repository, and explains `questions/`.
- **A3** spec fixed (`e356f9e`): the README says which number is the text's revision and that the package version is separate. The reference fixture's `0.3.0-draft` is deliberate: it records when that fixture was written. Open: the spec never states the format of a revision string.
- **A4** already clear: the conformance README says to install the browsers, and the agent found it there.
- **B1** spec fixed (`e356f9e`): MODULE-011 names `WidgetClass` and `suggestedTagName`.
- **B2** spec fixed (`e356f9e`): STANDALONE-006 lets a widget with no base package carry its default host in its own module.
- **B3** open: MODULE-009 does not say where a widget declares the specifiers it expects a host to resolve. Already tracked as the project's DIST-06 gap.
- **B4** already clear: STANDALONE-008 to STANDALONE-010 and the suite's `--help`; the agent found both. The suite takes the sidecar as a flag by design.
- **B5** open, suite: MODULE-017's check tells two builds apart by their rendered text, which nothing in the spec requires builds to differ in. The agent's CSS-comment workaround is aimed at the grader, as it says.
- **C1** spec fixed (`e356f9e`): LIFECYCLE-008 names the `config` property.
- **C2** spec fixed (`e356f9e`): `10-host-channel.md` §3.1 gives every call's arguments and result, `connect` included.
- **C3** spec fixed (`e356f9e`, reworded after review): §3.1 says the scope is `{ contentInstanceId, widgetId }`, passed by the widget, and not to be trusted by a host that has its own context. Open: no requirement says how a widget learns the two values. The reference viewer sets them as properties; the suite's own host sets neither and keys state by the scope the widget sends; both reference fixtures read them from attributes.
- **C4** suite fixed (`f4cb3d6`): both reference fixtures now call `recordEvent({ verb, payload })`. §3.1 also says it in so many words.
- **C5** spec fixed (`e356f9e`): A11Y-012's rationale says a default host inside the widget's module is host code.
- **C6** open: the spec does not say what a widget does when `connect()` rejects. The fixtures' "unavailable" notice is their convention.
- **C7** already clear: CHANNEL-013 to CHANNEL-016; the agent read them right.
- **D1** already clear: STATE-001 and STATE-020.
- **D2** open: STATE-006 asks a widget to report a discard, and no service in the closed surface can carry the report. Unsatisfiable as written.
- **D3** already clear: LIFECYCLE-011 and STATE-004/005.
- **D4** already clear: CHANNEL-021's rationale.
- **D5** already clear: LIFECYCLE-020, STATE-019 and A11Y-005.
- **E1** open: the spec says when an attempt starts and never when it ends. A widget with no submit step cannot tell.
- **E2** open: which `itemKind` a categorisation is. `matching` and `choice` both fit.
- **E3** already clear: TELEMETRY-028.
- **F1** open: §5 has no keyboard pattern for moving an item between containers. The agent's per-item single-answer selection is a reasonable reading, not a specified one.
- **F2** already clear: FOCUS-001, FOCUS-002 and FOCUS-005.
- **F3** open: the spec has no way to translate a widget's own interface text at runtime.
- **G1** suite fixed (`45e974b`): `--config <file>` hands a leaf widget content. With its example content this widget goes from 15 to 17 pass, 0 fail, and its interface is graded.
- **G2** already clear: the conformance README covers `--compare`, `--hostile` and `--isolated`.
- **G3** open, suite: "not separately evaluated" reads like something left to fix when it is not.
- **G4** open: nothing checks the `x-grout` vocabulary by machine, and no meta-schema ships.
- **H1** open: the spec assumes the Custom Elements Manifest without defining or citing it, and does not say where catalogs live.
- **H2** open: whether a form schema's root object takes `x-grout`.
- **H3** open: the form schema cannot say "one of the ids defined elsewhere in this config", so the editor accepts content the widget then refuses.
