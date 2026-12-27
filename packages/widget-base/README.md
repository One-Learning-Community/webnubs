# @webnubs/widget-base

The widget's half of the host-services channel: host discovery, the protocol
revision check, `connect()`, and the capability grant that `connect()` returns.
The main entry is plain JavaScript with no runtime dependency and no import of
any framework. A widget written as a bare `HTMLElement` gets the entire channel
from it — that is the project's thesis expressed as a package boundary rather
than as a paragraph, and it is checkable: import the main entry and assert that
nothing pulled a framework in.

This package is a convenience, never a requirement. A widget that imports
nothing from here and speaks the published protocol directly is graded by the
identical code path in the conformance suite and reaches the identical verdict.
If passing the suite ever needed this package, the boundary the suite exists to
measure would have leaked.

## Exports

| Subpath           | Contents                                                                                 |
| ----------------- | ---------------------------------------------------------------------------------------- |
| `.`               | The channel, the pushed-preferences stylesheet, and the asset address rule; no framework |
| `./lit`           | `WebNubsElement`, the Lit base class, for widgets that want one                          |
| `./state`         | The per-nub state plumbing: bounded calls, the record envelope, discard, gates           |
| `./keys-single`   | The single-answer keyboard pattern: one tab stop, wrapping arrows, Home, End             |
| `./keys-multiple` | The multiple-answer keyboard pattern: every option its own tab stop, arrows untouched    |
| `./keys-reorder`  | The reorder keyboard pattern: a chord moves an item, focus follows it                    |
| `./media`         | Media controls, their stylesheet, the clock, and a player over an audio or video element |
| `./text`          | Catalog text by the pushed language, placeholders, plurals, and direction                |
| `./slots`         | A slot-and-bank activity: the seeded bank order, move-on-choose, select sync             |
| `./attempts`      | A multi-item scored attempt: limits, scoring, telemetry, retry, its payload              |
| `./drag`          | Pointer dragging (mouse, touch, pen) that writes slot selects                            |
| `./core`          | The widget core: all per-widget protocol wiring, used by the adapters                    |
| `./solid`         | `defineSolidWidget`, which turns a Solid component into a widget element                 |

Every subpath is host-provided. A widget build externalises it, a host serves it,
and each subpath costs a host one import-map entry, mapped by its exact name. The
conformance harness (`packages/conformance/src/server.js`) and the nub kit's
allowed-import check (`packages/nub-kit/src/checks.mjs`) both read this package's
exports map, so adding a subpath edits no list in either. The host runtime
(`@webnubs/host-runtime`) keeps the one table of what a host maps, and tests check
it against this map.

Every subpath except `./lit` and `./solid` is framework-free: its reachable graph
names no bare specifier at all, so a host with no bundler serves `src/` verbatim and
a plain `HTMLElement` nub uses it without inheriting a framework. `./lit` imports
`lit` and `./solid` imports `solid-js` (and `solid-js/web`), both host-provided and
both optional peers: a widget uses at most one of them. Neither reaches the other.
`test/subpaths-import-nothing.test.js` asserts all of this for every subpath the
exports map carries, and `test/no-lit-in-main.test.js` for the main entry.

## Writing a widget

A widget declares what it is and writes what it does; the base does the rest (the host
connection, the empty and error notices, the root with `lang`, `dir` and the pushed
preference classes, saving and restoring, telemetry and the protocol `focus()`).

In Lit, extend `WebNubsElement` from `./lit` and write `renderActivity()`. In Solid, call
`defineSolidWidget(definition, Component)` from `./solid` with the same declarations in
`definition`; the component gets the host inputs as accessors and the verbs below on `w`.

What a widget declares:

- `widgetName` (`name` in Solid), `capabilities` (the host services it calls), `catalog` (its
  runtime text, with an optional `catalogPrefix`), and `focusTarget` (a selector the protocol
  `focus()` lands on). No form schema and no validator: the host checks the settings against the
  widget's form schema when it accepts the content (FORM-055), so they arrive already checked.
- `state`, in one of two shapes. `{ version, encode, decode }` keeps the record in the
  standard envelope (`{ stateVersion, payload }`) for you. `{ read, write }` lets the widget
  keep its own record: `write(model, config)` returns the stored value, and
  `read(value, config)` returns `{ discarded: false, model }` or `{ discarded: true, reason }`.
  Either way a record that cannot be read is discarded whole and reported, never half-applied.
- `unconfigured`, what shows before a host sets a config: `'empty'` (the default notice),
  `'blank'` (the root with nothing in it), `'invalid'` (the error notice) or `'ready'`.
- `empty`, a function of the config that returns true when a valid-looking config gives the
  learner nothing to do (too few items, say). The empty notice shows instead of the activity.
  `emptyPointer` names the field that is short (`/options`) for the check below, and the
  catalog's `check.empty` says what to add.
- `extraChecks(config)`, the rules a form schema cannot state (a passage whose blank markers do
  not parse, say). It returns `[{ pointer, key, values }]`; each `key` is resolved as
  `check.<…>` through the catalog. A problem here shows the error notice. Nothing checks the
  config's shape before these run, so a rule that throws counts as a refusal (`check.failed`).

If drawing the activity throws (content that skipped the host's check reached the page), the
widget shows its error notice in its place and logs one `console.error` per config.

What the class answers a host with: `WidgetClass.checkConfig(config, { locale })` returns `[]`
or one `{ pointer, message }` per problem (LIFECYCLE-027..030 in the element contract). It is
built from the declarations above, the same function the render gate uses, so a config it
accepts is a config the widget shows. It needs no element and no document. That holds only if
every refusal on config grounds goes through `empty` or `extraChecks`: a notice drawn
from `renderActivity` on a config condition is one the check never hears about.

What a widget writes (Lit names; Solid passes the same two through `w.state({ save, restore })`):

- `saveState()` returns the model to store, and `restoreState(model)` applies a stored one.
  A restore that arrives after the learner has acted is dropped for you.
- `save(values)` stores the model now and answers `{ ok: true }` or `{ ok: false, code }`.
  A failure costs a console line from the catalog's `diagnostic.notSaved`, with `values` and
  the `code` as its placeholders, and never an exception, an encoder that throws included.
- `memo(key, input, make)` (Lit) keeps what `make()` built until `input` changes. Use it for
  authored Markdown rendered to DOM nodes, so an unrelated re-render leaves the nodes, and any
  focus inside them, where they are. In Solid, memoise on the source string with `createMemo`.
- `startOver()` (Lit) begins a new activity in the same element after the host replaces the
  config with different content: the saved record is read again and the learner has not yet
  acted. Clear your own fields first.

A Lit widget that still defines the retired `renderWidget()` renders nothing; the base logs
one `console.error` naming the widget and asking for `renderActivity()`.

## `./core`

The widget core: every piece of per-widget protocol wiring, written once and imported by the
framework adapters (`./lit`, `./solid`). A widget built on an adapter never imports it directly.
A plain `HTMLElement` widget can hold one itself.

```js
import { HOST_INPUTS, createWidgetCore } from '@webnubs/widget-base/core';

const core = createWidgetCore(element, definition, adapter);
```

- `definition`: `name` (the suggested tag name), `capabilities`, and optionally `catalog`,
  `catalogPrefix`, `state` (`{ version, encode, decode }`), `empty`, `extraChecks` and
  `focusTarget`.
- `adapter`: `requestRender()`, `root()`, `save()` (the current model) and `restore(model)`.
- The adapter calls `connected()`, `disconnected()` and `rendered()` at those moments, and asks
  `view()` what to draw: `'refused'`, `'blank'`, `'empty'`, `'invalid'` or `'ready'`.
- The adapter calls `renderFailed(error)` when drawing the activity throws: the view becomes
  `'invalid'` for that config, with one console line.
- The widget calls `save()`, `record(verb, payload, extensions?)`, `announce(text)`, `beginAttempt()`,
  `endAttempt()`, `noteAction()`, `focusAfterRender(selector)` and `text(key, values)`, and reads
  `language`, `dir`, `rootClass` and `services`.

What it does without being asked: connects to the host and refuses an incompatible one; asks the
widget's own rules about each config object once; reads the saved record when the host and a
valid config exist, ignores it if the learner has already acted, reports a discarded record
(`webnubs-state-discarded` and a console line); bounds every read and write by the class's
`stateDeadlineMs`; renews the call lifetime on reconnect and aborts it on disconnect; applies a
pending focus after render; draws the host-absent notice. A definition with no `state` reads and
writes nothing, and one with no `empty` or `extraChecks` accepts any config.

A widget whose record is a running count (time spent, say) sets `restoreAfterAction: true` on its
`state`. Two things then change. A record that arrives after the learner acted is still handed to
`restore`, which adds it to what the widget has. And a save made before that first read has
answered is held and sent once when it does, carrying the sum, so a quick learner cannot write
over the record. If the widget leaves the page before the read answers, the held save is not
sent: it would be only what was done since the page opened, written over everything before. Any
other widget writes at once, and its newer work replaces the record.

The core defines no property on the element, so an adapter keeps it in a private field.

## Preferences (in `.`)

The host pushes `reducedMotion` and `contrast` (A11Y-011); a widget must not read them
from media features itself (A11Y-012). The main entry turns them into one shared
stylesheet and two classes, so every widget applies them the same way and none writes an
inline style:

- `preferenceClasses(element)` returns `'reduced-motion'`, `'contrast-more'`, both, or
  `''`. Only `reducedMotion === true` and `contrast === 'more'` raise anything.
- `preferenceStyleSheet()` returns one shared `CSSStyleSheet` (a frozen `{ cssText }`
  where there is no `CSSStyleSheet`, as in Node). `PREFERENCE_CSS` is its text.

The sheet matches `.root.contrast-more` and `.root.reduced-motion`, so the element that
gets the classes must also have the class `root`, and every token the widget reads must be
read inside it. `WebNubsElement` and `defineSolidWidget` add the sheet and the classes for you.
With a hand-written Lit element:

```js
static styles = [styles, preferenceStyleSheet()];
// in render():
html`<div class="root ${preferenceClasses(this)}">…</div>`;
```

With a plain `HTMLElement`:

```js
this.shadowRoot.adoptedStyleSheets = [ownSheet, preferenceStyleSheet()];
root.className = `root ${preferenceClasses(this)}`; // again whenever either property changes
```

Raised contrast keeps the page's theme: text and surface stay the theme's own, muted text
and borders become full-strength text, and borders take the strong width. A theme can
tune it with `--wn-contrast-more-fg`, `-surface`, `-accent` and `-danger`. With no theme,
text is black on white. Reduced motion zeroes `--wn-motion-duration` and
`--wn-motion-duration-flip`. See `docs/design/04-UI-SPEC.md` A-19.

## Addresses (in `.`)

`assetAddress(url)` is the one rule for an address a widget loads a file from, such as an image
or a recording. It returns the normalised address, or `null` when the widget must not load it:

- `https` is allowed.
- Plain `http` is allowed only on this machine (`localhost`, `*.localhost`, `127.x.x.x`, `[::1]`),
  which is where a development server and a test runner serve from.
- Everything else is refused: other schemes, `data:` and `blob:`, and a relative address.

`assetOf(value)` reads an asset from a widget's settings. An asset is an object: `src`, and
whichever of `alt`, `transcript`, `poster` and `tracks` the widget's form schema declares. It
returns `null` when there is no loadable `src`, and otherwise every member, safe to use:

```js
const image = assetOf(config.image);
if (image !== null) html`<img src=${image.src} alt=${image.alt} />`;
```

- `src` and `poster` have been through `assetAddress` (`poster` is `''` when absent or refused).
- `alt` and `transcript` are the strings as written, or `''`. A transcript is Markdown.
- `tracks` is a list of `{src, lang, label, kind}`: only entries with a loadable address and a
  language, `kind` being `captions` unless the entry says `subtitles`.

A host has already held the address to `https` when the content was saved; this is the widget not
relying on that. For a link in a learner's text, hand `httpsOnly` from `@webnubs/markdown-dom` to
the renderer as its `urlPolicy`.

## `./state`

The state plumbing every nub that stores work needs, written once so a fix lands
once. It needs no Lit and no DOM beyond an `EventTarget` for the discard report.

- `readStateBounded(services, scope, lifetime, deadlineMs)` and
  `writeStateBounded(services, scope, value, lifetime, deadlineMs)` settle every
  state call within a deadline the widget owns, composed with its lifetime signal
  (CHANNEL-013, CHANNEL-014, LIFECYCLE-014). They settle as the host's object
  answer, or as `{ok: false, code}` with `timeout`, `aborted` (the lifetime
  aborted before or during the call) or `transport` (a throw, a rejection, or an
  answer that is not an object; CHANNEL-015). They never reject. The host is
  handed a signal that aborts on expiry or on the lifetime's abort. The deadline
  is a plain timer, not a timeout signal, for the reason `src/channel.js` records.
  An undefined lifetime is one that never aborts.
- `STATE_DEADLINE_MS` is the default deadline, 5 000 ms: the channel's own
  `DEFAULT_TIMEOUT_MS`, so the package has one five-second number. A deadline that
  is not a finite number above zero falls back to it.
- `encodeStateRecord(version, payload)` returns `{stateVersion, payload}`
  (STATE-001, STATE-020); a version that is not a positive integer throws.
  `decodeStateRecord(value, version, decodePayload)` decodes strictly, whole or
  discarded whole (STATE-002 to STATE-005): `{discarded: false, model}`, or
  `{discarded: true, reason}` with `unknown-version` for another integer version
  and `uninterpretable` for anything else, including a payload the nub's
  `decodePayload` answers `undefined` for or throws on. It never throws and never
  runs a getter.
- `STATE_DISCARDED_EVENT` and `reportStateDiscard(target, reason, diagnostic)`
  report a discarded record (STATE-006): one composed, bubbling event carrying only
  `{reason}`, and the nub's own console line. The event name is this reference
  implementation's convention, not the protocol's (F-10); it lives here so
  resolving F-10 is one edit.
- `beginAttempt(target, services, logPrefix?)` records `attempt.started` with an
  empty payload once per attempt, guarded by `target.attemptUnderway`
  (TELEMETRY-006, TELEMETRY-007). The nub resets the flag on retry and derives it
  on restore. The flag is set before the call, and the call is guarded (below).
- `recordEventOrWarn(services, event, logPrefix?)` and
  `announceOrWarn(services, text, logPrefix?)` make one host call and survive a
  throw (a CHANNEL-015 defect) with one `console.warn` naming the dropped event or
  announcement. Nothing is called without services. The prefix defaults to
  `[@webnubs/widget-base]`.
- `createRestore(element, {ready, apply, settled?})` reads the stored record once when
  `ready()`, re-reads after a read the lifetime aborted (a move), and drops a read
  issued before `reset()` (F-87). It returns `{request, reset, hostConnected,
hostUpdated}`, the shape of Lit's `ReactiveController`, so a Lit element calls
  `addController`; a plain element calls `request()`. It reads `services`,
  `stateScope`, `calls.signal` and `constructor.stateDeadlineMs` off the element,
  and hands `apply` only a found value. Its `reading` is true from a read being sent
  until it answers, and `settled()` is called once it has. It reads nothing while `calls` is aborted,
  so renew the lifetime before `hostConnected` runs (before
  `super.connectedCallback()` in Lit).
- `readOwn`, `isPlainObject` and `hasExactKeys` read untrusted data without
  running a getter or reaching through a prototype.

**A host-provided deadline.** Because this subpath is served by the host, the code
that enforces a widget's CHANNEL-014 deadline is the host's code, as `lit` and the
channel already are (MODULE-005). What CHANNEL-014 guards against, a host service
that never answers, is still caught: the timer waits on the clock, not on the
service. A widget that wants the deadline inside its own hash-covered bytes can
carry its own race, as webnubs-estimate does.

A plain `HTMLElement` nub:

```js
import {
  STATE_DEADLINE_MS,
  decodeStateRecord,
  encodeStateRecord,
  readOwn,
  readStateBounded,
  reportStateDiscard,
  writeStateBounded,
} from '@webnubs/widget-base/state';

const VERSION = 1;
const decodePayload = (payload) => (readOwn(payload, 'done') === true ? { done: true } : undefined);

class MyNub extends HTMLElement {
  #lifetime = new AbortController();

  disconnectedCallback() {
    this.#lifetime.abort();
  }

  /** Nothing interactive before a config. The host checked it against the form schema. */
  get ready() {
    return this.config !== null && this.config !== undefined;
  }

  async restore(services, scope) {
    const answer = await readStateBounded(
      services,
      scope,
      this.#lifetime.signal,
      STATE_DEADLINE_MS,
    );
    if (answer.ok !== true || answer.found !== true) return;
    const decoded = decodeStateRecord(answer.value, VERSION, decodePayload);
    if (decoded.discarded) reportStateDiscard(this, decoded.reason, '[my-nub] record discarded');
    else this.done = decoded.model.done;
  }

  save(services, scope) {
    const record = encodeStateRecord(VERSION, { done: true });
    return writeStateBounded(services, scope, record, this.#lifetime.signal, STATE_DEADLINE_MS);
  }
}
```

## `./keys-single`

The single-answer keyboard pattern, moved here from the MCQ in 260928-tq0 so the
MCQ and the true/false nub share one copy. It needs no Lit and no DOM query.

- `attachSingleAnswerKeys(group, getOptions, {onActivate})` delegates one
  `keydown` and one `focusin` listener to `group` and returns a detach function.
  Exactly one option carries the tab stop (A11Y-013, UI-SPEC K-1). The four arrow
  keys move between options and wrap in both directions (A11Y-015, K-2); Home
  reaches the first option and End the last (A11Y-016, A11Y-017, K-3). Space calls
  `onActivate(option, index)` for the option it came from. The stop follows focus
  and never leads it, and nothing is focused on attach (F-3). A key held with Alt,
  Control or Meta, and a key from outside the options, is left alone and not
  prevented. It throws a `TypeError` for a group that is not an event target, a
  `getOptions` that is not a function, or a missing `onActivate`.
- `handledKeys` is the frozen set of keys it answers, read from the map the
  listener consults, so it cannot drift from what the module does.

The options are handed in through `getOptions`, read fresh per event, and never
looked up. The module touches an option only through `tabIndex`, `focus()` and
`contains()`, so it works against any element, Lit or not, and is unit-tested
against bare stubs (`test/keys-single.test.js`). The behaviour is what conforms;
the roving tab index is only how this module gets it.

**It must never grow the multiple-answer mode** (UI-SPEC K-6). A11Y-018 forbids a
multiple-answer group from intercepting the arrow and extremity keys at all, and
A11Y-014's rationale names one implementation serving both modes as the tempting
bug. `./keys-multiple` is therefore a separate module sharing no code with this
one (asserted by `widgets/mcq/test/keys-shape.test.js`).

```js
import { attachSingleAnswerKeys } from '@webnubs/widget-base/keys-single';

// After each render that replaces the option elements:
this.detachKeys?.();
this.detachKeys = attachSingleAnswerKeys(group, () => group.querySelectorAll('[role="radio"]'), {
  onActivate: (option, index) => this.choose(index),
});
```

## `./keys-multiple`

The multiple-answer keyboard pattern, moved here from the MCQ on 2026-12-25, body
unchanged, so a second widget can use it.

- `attachMultipleAnswerKeys(group, getOptions, { onActivate })` returns a detach
  function. Every option stays its own tab stop (A11Y-014). Space activates the
  option it came from. The arrow, Home and End keys are never intercepted
  (A11Y-018): there is no handler for them at all.
- `handledKeys` is the frozen set of keys it answers.

It imports nothing and shares no code with `./keys-single` or `./keys-reorder`.

## `./keys-reorder`

The reorder keyboard pattern, moved here from the ordering widget on 2026-12-25,
body unchanged. The argument for each of its choices is the header of
`src/keys-reorder.js`.

- `attachReorderKeys(group, getItems, handlers)` returns a detach function. A
  modifier-qualified arrow moves the focused item; focus follows the item.
- `performMove(operation, index, delta, focusHint)` is the one definition of a
  move, for the keyboard path and for a widget's own buttons.
- `moveItem(order, index, delta)` returns the new order, or `null` when the move
  is refused: an index naming no item, a zero step, or a move past either end.
- `handledKeys` is the frozen set of chords it answers.

It imports nothing and shares no code with either selection module.

## `./media`

What a widget needs to play a recording, shared by the video and audio widgets. It imports
nothing and carries no words.

- `mediaControls(html, model)` returns the control bar as a Lit template: play or pause, a
  position slider that speaks its time, the time, and a speed control and a captions toggle
  when the model asks for them. The caller hands in Lit's `html`, so this module stays
  Lit-free. `model` is `{ text, playing, current, duration, max?, onPlay, onPause, onSeek,
captions?, rate? }`. `text(key, values)` is the widget's own catalog; it is asked for
  `play`, `pause`, `position`, `time`, and, when drawn, `captions`, `speed` and
  `speed.option`. `max` is a seek limit in seconds.
- `clipButton(html, model)` is one button for a short clip, such as a word said aloud on a card:
  it plays, and while the clip plays it stops it. `model` is `{ text, playing, onPlay, onStop }`;
  `text` is asked for `clip.play` and `clip.stop`. Stopping is the caller's to define; for a
  clip, pause and seek to 0. Use it with `createElementPlayer` and an `<audio>` element the
  widget renders.
- `mediaStyleSheet()` is its stylesheet, for `static styles` beside `uiStyleSheet()`.
  `MEDIA_CSS` and `MEDIA_TOKEN_DEFAULTS` are the text and the token fallbacks.
- `MEDIA_RATES` is the speeds offered: 0.75, 1, 1.25, 1.5 and 2.
- `formatTime(seconds)` writes `m:ss`, or `h:mm:ss` once there are hours.
- `createElementPlayer(element)` wraps an `<audio>` or `<video>` element as an `EventTarget`
  that dispatches `ready`, `time` (`{current, duration}`), `state` (`playing`, `paused`,
  `buffering`, `ended`) and `error`, with `play()`, `pause()`, `seek(seconds)`,
  `setRate(rate)`, `setCaptions(on)` and `destroy()`. The widget renders the element and owns
  it.
- `createPlayMeter({ now?, spent?, played? })` keeps two counts in seconds, both counting a
  replay again: `spent`, the clock time the recording was playing, and `played`, how much of the
  recording went by. The widget calls `start(position)` and `stop()` as playing starts and
  stops (a stop while it waits for more of the file, too), `tick(position)` for each position
  the player reports, `jump(position)` when the learner moves and `rate(value)` when they change
  speed. `report()` gives `{ secondsSpent, secondsPlayed }` in whole seconds, to send beside an
  event as `record(verb, payload, { [MEDIA_NAMESPACE]: meter.report() })`. It judges nothing. A
  position that moves more than four times faster than the clock is a jump. A silence of more
  than five seconds between reports is not taken as it stands: if the recording moved on (a
  locked phone) the clock gets what it moved at the speed chosen, and otherwise at most five
  seconds.
- `MEDIA_NAMESPACE` is `webnubs.media`, the name those counts travel under in an event's
  `extensions`. A host or adapter that wants them registers that name; any other drops the
  entry, as the telemetry specification requires.

```js
import { html } from 'lit';
import { createElementPlayer, mediaControls } from '@webnubs/widget-base/media';

// In render:
mediaControls(html, {
  text: (key, values) => this.text(key, values),
  playing: this.playing,
  current: this.current,
  duration: this.duration,
  onPlay: () => this.player.play(),
  onPause: () => this.player.pause(),
  onSeek: (seconds) => this.player.seek(seconds),
  rate: { value: this.rate, onChange: (rate) => this.player.setRate(rate) },
});
```

## `./text`

A nub's display text and writing direction. It needs no Lit and no DOM.

- `createTextResolver({catalogs, prefix, defaultLocale})` returns
  `resolveText(language, key, {count, values})`. `catalogs` is the nub's own
  bundled JSON, passed in and keyed by primary language subtag (FORM-028), for
  example `{en}`. `prefix` is the nub's key namespace, such as `webnubs-true-false.`,
  prepended to every key. `defaultLocale` (default `en`) is used when the host has
  pushed no language.
  - The pushed language (A11Y-010) is matched on its primary subtag, so `en-GB`
    resolves against `en`. **No language falls back to English**: a language the
    nub does not ship renders the key (FORM-033).
  - An absent or empty entry renders the full key verbatim, never blank
    (FORM-034).
  - `values` fills `{name}` placeholders and nothing else; an unsupplied
    placeholder stays as written. It is not a message-format implementation.
  - A finite `count` tries `<key>.<category>` from `Intl.PluralRules`, then
    `<key>.other`, then `<key>`. Plurals never come from a comparison with one.
  - It never throws. The catalog table is a frozen null-prototype copy read
    through own properties, so a tag such as `constructor` resolves to nothing.
- `directionFor(language, defaultLocale)` returns `ltr` or `rtl` from
  `Intl.Locale`'s text info for the pushed tag, never from the document, and
  `auto` for a tag the platform cannot answer for.

```js
import { createTextResolver, directionFor } from '@webnubs/widget-base/text';
import en from './messages/en.json' with { type: 'json' };

const resolveText = createTextResolver({ catalogs: { en }, prefix: 'my-nub.' });

resolveText(this.contentLanguage, 'attempt.counter', { values: { n: 2, max: 3 } });
// "Attempt 2 of 3", from "my-nub.attempt.counter": "Attempt {n} of {max}"
root.dir = directionFor(this.contentLanguage);
```

## `./slots`

The plumbing of a nub whose learner fills slots from a shared bank of entries,
each slot a native `<select>` (webnubs-fill-blanks' word bank, webnubs-matching). It needs
no Lit and no DOM beyond the root it is handed.

- **Entries, not strings, are the unit.** A slot holds a bank entry's index or
  `null`, so two identical words are two entries. A nub judges by the entry's text.
- `seededShuffle(items, seedText)` returns a new array in an order fixed by
  `seedText` (FNV-1a seeding mulberry32): the same on every load and in every
  engine, so a stored entry index keeps its meaning. Seed it from what the entries
  are, never from the learner.
- `placeEntry(responses, slot, entry)` returns `{responses, from}`. An entry
  already in another slot **moves**: that slot empties and `from` names it, so the
  nub can say so through `announce`. `null` empties `slot`. Pure.
- `syncSlotSelects(root, selector, responses)` sets each matched select's `.value`
  after a render, because a `selected` attribute is only an option's default and
  an engine need not re-apply it to a select the learner has changed. The slot's
  index is read from `data-slot`, else `data-blank`. The selector is required.

```js
import { placeEntry, seededShuffle, syncSlotSelects } from '@webnubs/widget-base/slots';

this.bank = seededShuffle([...answers, ...distractors], JSON.stringify([answers, distractors]));
const { responses, from } = placeEntry(this.responses, slot, entry);
// in updated():
syncSlotSelects(this.renderRoot, 'select[data-slot]', this.responses);
```

## `./attempts`

The scored-attempt loop of a nub that judges several items per attempt
(webnubs-fill-blanks, webnubs-matching). The record envelope stays with `./state`; this is
the payload inside it and the telemetry a checked attempt produces.

- `attemptLimit(config)` reads `maxAttempts` as an own member: an integer of at
  least 1, or `null` for unlimited. `attemptsRemain(attempts, max)` answers from it.
- `scoreAttempt(judged, previousBest)` returns `{correct, total, score, best}`.
  `best` keeps the higher: trying again cannot lower a result.
- `recordScoredAttempt(services, items, {score, complete, summary}, logPrefix?)`
  sends one `item.responded` per `{itemId, itemKind, response, judgement}`, then
  one `result.scored`, then one `announce(summary)` (A11Y-007). Synchronous, and a
  no-op without services. Each call is guarded on its own, so a host that throws
  on one never costs the rest.
- `retryResponses(responses, judged)` keeps what is right, clears what is wrong,
  and returns `{responses, firstCleared}` (-1 when nothing was cleared).
- `encodeAttemptPayload(model)` and `decodeAttemptPayload(payload, {count, key,
isResponse})` are the strict `{responses, attempts, checked, best, key}` rules:
  exact keys; the nub's `key` must match (it names what the responses were made
  against); exactly `count` responses, each `null` or accepted by `isResponse`;
  `attempts` an integer of at least 1; `checked` a boolean that implies a `best`;
  `best` in [0, 1] or `null`. Anything else decodes to `undefined`: discard.

```js
import { decodeAttemptPayload, encodeAttemptPayload } from '@webnubs/widget-base/attempts';
import { decodeStateRecord, encodeStateRecord } from '@webnubs/widget-base/state';

const encode = (model) => encodeStateRecord(1, encodeAttemptPayload(model));
const decode = (value, count, key) =>
  decodeStateRecord(value, 1, (payload) =>
    decodeAttemptPayload(payload, { count, key, isResponse: Number.isSafeInteger }),
  );
```

## `./drag`

A second interface over slot selects: dragging a bank entry onto a slot, a placed
entry to another slot, or a placed entry back to the bank. Mouse, touch and pen all
go through Pointer Events.

- `attachSlotDrag(root, {sources, slots, grips, bank, reducedMotion, onAnnounce})`
  delegates its listeners on the nub's shadow root and returns `detach()`. Attach
  once the root exists; detach on disconnection.
  - `sources` matches the bank's entries. Each carries `data-entry` (its index),
    `data-word` (its text), and `data-used` once placed; a used entry does not drag.
  - `slots` matches slot wrappers, each holding exactly one `<select>` whose index
    is `data-slot` (or `data-blank`). A wrapper may be a whole row, which gives a
    bigger drop target.
  - `grips` matches the grip a filled, unchecked slot renders inside its wrapper.
  - `bank` matches the bank, which is a drop zone for placed entries.
  - `reducedMotion()` reads the nub's pushed property (A11Y-012).
  - `onAnnounce({type, entry, label, slot})` reports `pickup`, `cancel` and
    `cleared`. The module holds no text: the nub says them through `announce`.
- **A drop writes the select, and only the select:** `.value`, then a bubbling
  `change` that, like a native one, does not leave the shadow root. `resolveDrop`
  is the pure rule for what a drop does. The nub's own change handler does the rest, so content, stored state,
  telemetry and the "placed/moved" announcement are the keyboard's code path. A
  drop on the bank sets `''` and reports `cleared`.
- **A drag from a slot starts on its grip, never on the select**, because a
  pointerdown on a select opens its native picker. Render the grip as CSS
  `content` with empty alternative text, `aria-hidden="true"`, not focusable.
- A press becomes a drag only after 4 px (`DRAG_THRESHOLD_PX`, `pastThreshold`),
  so a click does nothing. Escape, `pointercancel`, a drop outside every target, a
  drop on the slot it came from and a drop on a disabled select all cancel.
- It sets `data-dragging` on the source, `data-drop-target` on the slot or bank
  under the pointer, and renders a `[data-drag-ghost]` element (aria-hidden,
  positioned through CSSOM, never a parsed style attribute) for the nub to style.
- The ghost follows the pointer either way. A cancel returns it over
  `--wn-motion-duration`, skipped under `reducedMotion()`; a drop does not animate.
- Held within 40 px of the top or bottom of the viewport, a drag scrolls the page
  (`edgeScrollStep`), because a touch drag cannot scroll it any other way. Only the
  page scrolls, not an inner scroll container. Losing pointer capture cancels.
- The selects stay the complete keyboard and assistive-technology path. Nothing
  here is focusable, nothing changes the tab order, and there is no live region.

```js
import { attachSlotDrag } from '@webnubs/widget-base/drag';

// Attach once rendered, detach on disconnection, and attach again on reconnection: Lit
// reuses the render root, so firstUpdated does not run a second time.
firstUpdated() {
  this.attachDrag();
}
connectedCallback() {
  super.connectedCallback();
  if (this.hasUpdated) this.attachDrag();
}
disconnectedCallback() {
  this.detachDrag?.();
  this.detachDrag = undefined;
  super.disconnectedCallback();
}
attachDrag() {
  if (this.detachDrag !== undefined) return;
  this.detachDrag = attachSlotDrag(this.renderRoot, {
    sources: '.bank li[data-entry]', slots: '.slot', grips: '.grip', bank: '.bank',
    reducedMotion: () => this.reducedMotion === true,
    onAnnounce: ({ type, label, slot }) => this.services?.announce(/* catalog text */),
  });
}
```

`lit` is a `peerDependency` because a consumer of `./lit` supplies it, and a
`devDependency` because the test that proves the main entry never imports it
needs it resolvable. It is never a `dependency`: that would put a framework in
the main entry's install graph even though nothing there imports it, which
weakens the one claim this package exists to make checkable.
