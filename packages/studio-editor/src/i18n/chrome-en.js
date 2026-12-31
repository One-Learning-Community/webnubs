// The studio's own chrome catalog, in English, as source text.
//
// TWO CATALOGS, NEVER CONFLATED (FORM-039, FORM-040, UI-SPEC I-1). The widget FIELD
// catalog ships beside a widget's `form-schema.json` and supplies its labels and
// descriptions. This is the other one: the studio's own interface strings —
// "Required", the empty state, the could-not-be-built state, every field-error
// template. A translator localising a widget's editor under SCHEMA-04 touches the
// first and never this, which is the whole content of the claim that they can do it
// from the schema alone.
//
// WHY THE STUDIO SHIPS ITS OWN `en` RATHER THAN RENDERING KEYS. `resolve.js`'s third
// tier renders the key verbatim, and for a WIDGET catalog that is exactly right:
// a raw `deck.title.label` on screen names the translation somebody has not done
// yet, and it is a string they can search their catalog for. The studio's own
// strings are not in that position. There is no absent translator to signal — the
// studio is the source of these strings, so the source text IS the resolution, and
// an embedder who supplies nothing must get a working editor rather than a form
// covered in dotted identifiers.
//
// `editor-context.js` therefore stacks this UNDER the host's two catalogs and OVER
// the verbatim-key tier: platform override, then host chrome bundle, then this,
// then the key. FORM-031's order is preserved; a fourth tier is added below it, and
// only for the studio's own keyspace.
//
// EVERY USER-VISIBLE STRING IN THIS PACKAGE IS HERE OR IN A WIDGET'S CATALOG. UI-SPEC
// I-3 forbids a display literal in a component, and `test/no-display-literals.test.js`
// enforces it over every single-file component's template. This file is the place
// those strings live; it is data, not a component, which is what makes the rule
// checkable rather than aspirational.
//
// This module imports nothing.

/**
 * The English source values, keyed exactly as the components resolve them.
 *
 * Flat and string-keyed, which is FORM-028's shape and the shape every translation
 * tool already ingests. Placeholders in braces are filled by `./fill.js`; `{n}` is
 * filled by the resolver itself, which also selects the plural category, so a key
 * carrying a count is written with its category suffix.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const CHROME_EN = Object.freeze({
  // The form landmark's accessible name. A form with no name is a form a screen
  // reader announces as "form", which on a page with a toolbar and an editor is
  // one of two things called the same thing.
  'studio.form.label': 'Content fields',
  'studio.form.loading': 'Loading the editor',

  // The required badge. THE LITERAL WORD, TRANSLATABLE, NEVER AN ASTERISK ALONE:
  // an asterisk carries no accessible name, cannot be localised, and means
  // "footnote" to about half the people who see it.
  'studio.field.required': 'Required',

  // Under an empty field the widget marked as recommended (FORM-063). Advice, not an error: it
  // says in the same breath that nothing is stopped.
  'studio.field.recommended': 'Recommended. You can still save and publish without it.',

  // E1 empty.
  'studio.empty.heading': 'No editable fields',
  'studio.empty.body':
    "This widget's schema declares no fields, so there is nothing to edit. The content can still be published as-is.",

  // E1 error. C-1: the copy never blames the author for a packaging fault, and it
  // names the artefact, because naming it is the only thing that makes the state
  // actionable by the person who can act on it.
  'studio.unbuilt.heading': 'This editor could not be built.',
  'studio.unbuilt.body': '{artifact} did not pass validation: {reason}.',
  'studio.unbuilt.advice':
    'The widget was installed with a schema the studio cannot read. This is a packaging fault, not a content fault. Ask an administrator to reinstall the widget.',

  // A field the adapter could not build. Same rule: a packaging fault, named.
  'studio.diagnostic.heading': 'This field could not be built.',
  'studio.diagnostic.advice':
    'This is a fault in how the widget was packaged, not in the content. Ask an administrator to reinstall the widget.',
  'studio.diagnostic.not-a-subschema':
    'The schema holds something that is not a field at {offending}.',
  'studio.diagnostic.missing-field-type':
    'The field {offending} does not say what kind of field it is.',
  'studio.diagnostic.unknown-field-type':
    'The field type {offending} is not one this studio knows.',
  'studio.diagnostic.unresolvable-ref':
    'The reference {offending} points at nothing this studio will follow.',
  'studio.diagnostic.circular-ref': 'The reference {offending} points back at itself.',
  'studio.diagnostic.recursive-schema':
    'The field {offending} contains itself, so the form would have no fixed depth.',
  'studio.diagnostic.repeat-without-items':
    'The repeating group {offending} does not say what one item looks like.',
  'studio.diagnostic.unknown':
    'The field at {offending} could not be built, for a reason this studio has no name for.',

  // A field type this build of the studio does not render yet. It is not an error
  // and it is not the author's problem, so it says what it is.
  'studio.field.unbuilt': 'This field type is not available in this build of the studio yet.',
  'studio.children.heading': 'Children',
  'studio.children.scoring': 'Scoring',
  'studio.children.scoring.mean': 'Average',
  'studio.children.scoring.all-or-nothing': 'All must be right',
  'studio.children.scoring.best-of': 'Best one',
  'studio.children.skipped': 'Skipped',
  'studio.children.skipped.exclude-from-denominator': 'Leave them out',
  'studio.children.skipped.count-as-zero': 'Count them as zero',
  'studio.children.choose': 'Choose…',
  'studio.children.requireAnswers': 'Require answers to continue',
  'studio.children.custom': 'This container has custom gates:',
  'studio.children.custom.rule': '{slot} waits until {observed} is {aspect}',
  'studio.children.custom.replace': 'Replace with Require answers',
  'studio.children.aspect.attempted': 'attempted',
  'studio.children.aspect.responded': 'responded to',
  'studio.children.aspect.complete': 'complete',
  'studio.children.unplaced': 'Not placed yet',
  'studio.children.unplaced.note':
    'These widgets belong to this container, but its settings do not place them, so learners never see them. This happens after an update to the container. Place each one, or remove it.',
  'studio.children.unplaced.place': 'Place',
  'studio.asset.label': 'Label',
  'studio.asset.top': 'Widgets in this content',
  'studio.asset.open': 'Open',
  'studio.asset.start': 'Choose a widget to start with',
  'studio.asset.start.again': 'Choose a different widget',
  'studio.asset.start.none': 'No widgets are installed yet. Install one, then open this page again.',
  'studio.asset.breadcrumb': 'Where you are',
  'studio.asset.tooDeep':
    'This is more than three containers deep. It still works, but scores this far down are hard to predict.',
  'studio.asset.loading': 'Loading the widgets in this content…',
  'studio.slot.unavailable': 'A widget placed here is edited where the whole content is open.',
  'studio.slot.choose': 'Choose a widget',
  'studio.slot.add': 'Add',
  'studio.slot.holds': 'Holds: {name}',
  'studio.slot.missing': 'This place points at a widget that is not in this content.',
  'studio.slot.failed': 'This widget could not be loaded, so its settings cannot be shown.',
  'studio.slot.addFailed':
    '{name} could not be loaded, so it was not added. Try again, or choose another widget.',
  'studio.slot.open': 'Open {name}',
  'studio.slot.remove': 'Remove',
  'studio.slot.confirm.question': 'Remove this widget and everything in it?',
  'studio.slot.confirm.confirm': 'Remove it',
  'studio.repeat.sorted': '{label} kept in order: this item moved to position {position}.',

  // E2 — a custom field whose element never arrives (AUTHORING-006, AUTHORING-009).
  //
  // BOTH SENTENCES NAME THE FIELD AND THE ELEMENT, and that is what makes them
  // actionable by the only person who can act on them. "A field failed to load" sends an
  // author to an administrator with nothing. "The field Hotspots expects the element
  // acme-hotspot-picker, which the installed widget did not register" sends an
  // administrator to a vendor with everything. This is CHANNEL-005's discipline for the
  // incompatible-host notice, reused: name the artefacts, carry no stack, carry no
  // internal path, and address the person who can fix it.
  //
  // AND NEITHER BLAMES THE AUTHOR, which AUTHORING-009 makes normative rather than
  // advisory. No sequence of edits to content produces either state; telling an author
  // their content is broken when the widget is broken sends them to fix something they
  // cannot reach, and they will spend real time on it before anybody works out that they
  // cannot. `studio.diagnostic.advice` carries the remedy and is reused verbatim.
  'studio.customField.element-not-installed':
    'The field {label} expects the element {element}, which the installed widget did not register.',
  'studio.customField.element-never-defined':
    'The field {label} expects the element {element}, which never became available.',
  'studio.customField.unknown':
    'The field {label} expects the element {element}, which could not be used for a reason this studio has no name for.',

  // E3 — the repeatable group.
  //
  // `{itemLabel}` is the group's own resolved label and is filled by `./fill.js`;
  // `{n}` is filled by the resolver, which also selects the plural category, so
  // every counted key is written with its category suffix. "1 items" reads as
  // carelessness in English and as broken grammar in a language with six categories.
  'studio.repeat.empty': 'No {itemLabel} yet',
  'studio.repeat.add': 'Add {itemLabel}',
  'studio.repeat.count.one': '{n} item',
  'studio.repeat.count.other': '{n} items',
  // An ORDINAL rendered through a cardinal selector, which is a known and accepted
  // inaccuracy: both categories carry the same string, so the selection cannot
  // produce a wrong form, and the count still passes through `Intl.NumberFormat`.
  // A translator whose language inflects the ordinal writes both entries.
  'studio.repeat.item.one': 'Item {n}',
  'studio.repeat.item.other': 'Item {n}',
  // The list layout: the selected item's heading, a row with an empty title, and the
  // marker on a row whose item holds an error. `{n}` and `{total}` arrive formatted.
  'studio.repeat.itemHeading': '{itemLabel}: {n} of {total}',
  'studio.repeat.untitled': 'Untitled',
  'studio.repeat.attention': 'Needs attention',
  // Reordering. The grip and the compact row's remove control are the two icon-only
  // controls, so these are their names. `{title}` is the row's title, or `Item {n}`
  // when the item has none (`studio.repeat.item.*`).
  'studio.repeat.grip': 'Reorder {title}',
  'studio.repeat.removeItem': 'Remove {title}',
  // What a screen reader hears while an item is moved by keyboard. `{label}` is the row
  // title; `{position}` and `{total}` arrive formatted.
  'studio.repeat.instructions':
    'Press Space or Enter to pick up, and again to drop. Use the up and down arrow keys to move, Home and End to jump to the start or end, and Escape to cancel.',
  'studio.repeat.announce.lifted': 'Picked up {label}, position {position} of {total}',
  'studio.repeat.announce.moved': 'Moved {label} to position {position} of {total}',
  'studio.repeat.announce.dropped': 'Dropped {label} at position {position} of {total}',
  'studio.repeat.announce.atStart': '{label} is already first',
  'studio.repeat.announce.atEnd': '{label} is already last',
  'studio.repeat.announce.cancelled':
    'Cancelled. {label} is back at position {position} of {total}',
  'studio.repeat.remove': 'Remove',
  // The two-step confirmation. Shown only when the item holds a value.
  'studio.repeat.confirm.question': 'Remove this item?',
  'studio.repeat.confirm.confirm': 'Remove',
  'studio.repeat.confirm.cancel': 'Cancel',

  // E7 — the Markdown tiers.
  //
  // THE FLATTENING REPORT, AND C-2 IS A CONSTRAINT ON THIS STRING RATHER THAN ON THE
  // CODE THAT RENDERS IT. FORM-023 makes block syntax in an inline-tier field
  // explicitly NOT invalid, and the specification's flattening paragraph is
  // explicitly non-normative and explicitly not a verdict. So this reports, in the
  // past tense, what happened — and it never uses the vocabulary that describes a
  // rejected value, and never attributes the outcome to the author, because the
  // field's tier was the WIDGET author's choice. `test/flattening.test.js` asserts
  // the resolved string against an explicit list of forbidden words, so a copy edit
  // that reintroduces one fails there rather than being noticed by a reader.
  // E7 empty: the placeholder IS the empty state for a text control, so it says what
  // the control accepts rather than repeating the label.
  'studio.markdown.placeholder': 'Write in Markdown',
  'studio.markdownInline.placeholder': 'Write in Markdown (inline formatting only)',

  'studio.markdown.flattened.one':
    '{n} formatting element was removed because this field accepts inline formatting only: {list}.',
  'studio.markdown.flattened.other':
    '{n} formatting elements were removed because this field accepts inline formatting only: {list}.',
  'studio.markdown.element.heading': 'headings',
  'studio.markdown.element.list': 'lists',
  'studio.markdown.element.listItem': 'list items',
  'studio.markdown.element.blockquote': 'block quotes',
  'studio.markdown.element.code': 'code blocks',
  'studio.markdown.element.thematicBreak': 'horizontal rules',
  'studio.markdown.element.table': 'tables',
  'studio.markdown.element.tableRow': 'table rows',
  'studio.markdown.element.tableCell': 'table cells',
  'studio.markdown.element.definition': 'link definitions',
  'studio.markdown.element.break': 'line breaks',
  'studio.markdown.element.paragraph': 'paragraphs',

  // E4 — the migration notice (MIGRATE-046).
  //
  // FOUR HEADINGS RATHER THAN ONE, BECAUSE ONE SENTENCE CANNOT HONESTLY COVER THE
  // FOUR THINGS THE RUNNER REPORTS. "Content updated from version 1 to 4" is right
  // for a chain that ran to the end and a lie about a chain whose third step raised;
  // and two of the four exist because the runner reports conditions in which there is
  // no span to name at all. See `../migration-chain.js` for which is selected when.
  //
  // THE UNREADABLE HEADING NAMES NO VERSION, AND THAT IS THE WHOLE REASON IT EXISTS.
  // When an endpoint is not a revision the runner reports `fromVersion` and
  // `toVersion` of `0` — sentinels, because MIGRATE-020 requires two integers and
  // there were none — with the values that actually arrived carried beside them. A
  // heading that filled those in would tell an author their content was updated FROM
  // VERSION 0, which ENVELOPE-029 makes impossible and which nobody can act on.
  'studio.migration.heading': 'Content updated from version {from} to version {to}',
  'studio.migration.heading.incomplete':
    'Content could not be fully updated from version {from} to version {to}',
  'studio.migration.heading.ahead':
    'This content was written for version {from} of this widget, which is later than the installed version {to}',
  'studio.migration.heading.unreadable':
    'This content does not say which version of this widget it was written for',

  // `{n}` is filled by the resolver, which also selects the plural category — so the
  // key is written with its suffix. A HARDCODED PLURAL IS AN UNTRANSLATABLE LITERAL:
  // "1 changes were applied" reads as carelessness in English and as broken grammar
  // in a language with six categories, and `n === 1 ? a : b` is wrong SILENTLY in
  // most of the languages SCHEMA-04 exists to serve.
  'studio.migration.body.one':
    '{n} change was applied automatically when this content opened. Review it before publishing.',
  'studio.migration.body.other':
    '{n} changes were applied automatically when this content opened. Review them before publishing.',
  // The count-free case. A count of zero selects the `other` category in English, so
  // without this key a chain that applied nothing would read "0 changes were applied
  // automatically" — grammatical, and a strange thing to tell somebody.
  'studio.migration.body.none':
    'Nothing in this content was changed. The list below says why, and what it means for publishing.',

  'studio.migration.show': 'Show what changed',
  'studio.migration.hide': 'Hide what changed',

  // One row per step. `{from}` and `{to}` are the revisions the runner DERIVED from
  // the record's own version rather than read off it, so a widget author cannot
  // mislabel their own step.
  'studio.migration.step': 'Version {from} to version {to}',
  // The row for an entry whose endpoints were not revisions. It names what arrived,
  // unrepaired, which is MIGRATE-027's discipline carried through to the screen.
  'studio.migration.step.unreadable':
    'This content declared {declared} and the installed widget declared {target}. Neither is a version number.',

  // COLOUR IS NEVER THE ONLY SIGNAL (1.4.1), AND THIS ROW IS WHERE THAT IS TRUE FOR
  // A LOSSY STEP. The word is in the text, in its own row, so removing every colour
  // from the notice leaves the state distinguishable — and so a screen reader
  // announces it rather than announcing a tint nobody can hear.
  'studio.migration.lossy': 'Lossy: some data could not be carried over in this step.',

  'studio.migration.outcome.applied': 'This step was applied.',
  'studio.migration.outcome.failed': 'This step did not complete: {reason}',
  'studio.migration.outcome.gap':
    'The installed widget supplied no step for this version, so nothing was changed.',
  'studio.migration.outcome.duplicate-version':
    'The installed widget supplied two different steps for this version, so nothing was changed.',
  'studio.migration.outcome.ahead-of-schema':
    'There is no way back from a later version, so nothing was changed.',
  // A kind this build of the studio has no name for. It renders a row rather than
  // nothing, because an entry that falls through renders as an author believing their
  // document upgraded cleanly — the failure `@webnubs/migrate`'s own closed set exists
  // to prevent, arriving one layer down in the consumer.
  'studio.migration.outcome.unknown':
    'This step reported something this build of the studio has no name for. Ask an administrator to check the widget.',

  // What the one live region carries when the notice appears. Composed HERE rather
  // than by joining two strings in a component, so a translator can reorder the two
  // halves — which is a thing translators do — instead of inheriting an English
  // sentence order baked into a template.
  'studio.migration.announcement': '{heading}. {body}',

  // The widget preview (05.1-UI-SPEC § Copywriting Contract).
  //
  // STUDIO CHROME, NOT WIDGET CHROME, and the two catalogs stay apart. FORM-039 and
  // 03-UI-SPEC I-1 draw the line, and a translator localising a widget's editor under
  // SCHEMA-04 touches none of these keys: they belong to the tool rather than to the
  // content, and the widget on the stage speaks for itself in its own words.
  'studio.preview.heading': 'Preview',

  // E2 empty. NOT "no content yet" and not a blank stage: a widget handed no
  // configuration renders blank, and a blank widget reads as broken rather than as "you
  // have not written anything yet". The second sentence says what will make it appear,
  // so the state is a step in the author's task rather than a verdict on it.
  'studio.preview.nothing':
    'Nothing to preview yet. The preview appears as soon as this content can be rendered.',

  // E1 error, and the only failure state the panel has of its own. C-5: it names the
  // artifact and blames nobody — `studio.customField.element-never-defined`'s sentence
  // with the field clause removed, deliberately, so the two read as the same class of
  // fault, which they are. AUTHORING-009's prohibition binds by analogy: no sequence of
  // edits to content produces this state.
  'studio.preview.element-never-defined':
    'This preview expects the element {element}, which never became available.',

  // The two staleness variants (D-21, S-4). C-1: both open with the same clause, word for
  // word, so a screen-reader user can recognise and skip a notice they have already read
  // rather than re-parsing it every time their situation changes. C-2: "could be
  // rendered" rather than "valid" — which is the studio's word for a field verdict — or
  // "complete", which promises that everything required is filled in and is only one of
  // the reasons a document fails to render. C-4: neither names a count, because the
  // publish refusal already carries one where the author can act on it.
  'studio.preview.stale.editing':
    'Showing the last version that could be rendered. Leave the field you are editing to update the preview.',
  'studio.preview.stale.incomplete':
    'Showing the last version that could be rendered. The preview updates once the fields marked in the form are fixed.',

  // C-6. Two absences and one presence, in that order, and every clause is checkable
  // against a service: not saved is the discarded write, not recorded is the discarded
  // event — an author is not a learner — and the status region is the routed announce.
  // This is where the phase's own success criterion is written down in the author's
  // language.
  'studio.preview.note':
    "Nothing you do here is saved or recorded. What the widget announces is sent to this page's status region, where a screen reader reads it.",

  // F-3 and F-6. The lead introduces values READ BACK OFF THE ELEMENT rather than the
  // values the studio intended to send, and the source line answers the colleague
  // question in one sentence: without it, an author whose machine reports reduced motion
  // sees no flip animation, a colleague sees one, and the honest conclusion available to
  // either of them is that the widget is broken.
  'studio.preview.delivered': 'Preferences this preview is delivering to the widget:',
  'studio.preview.delivered.source':
    'These come from this browser unless the platform embedding the studio supplied them.',

  // The three terms. "Content language" rather than "Language", because the value is
  // A11Y-010's content language and the studio's own interface language is a different
  // thing that happens to supply it today (Finding 3).
  'studio.preview.pref.language': 'Content language',
  'studio.preview.pref.motion': 'Motion',
  'studio.preview.pref.contrast': 'Contrast',

  // The Theme section (theming tokens). `{other}` is the paired token's description, `{value}`
  // the widget's declared default, both rendered verbatim.
  'studio.theme.heading': 'Theme',
  'studio.theme.heading-group': 'Theme this group',
  'studio.theme.reset': 'Reset',
  'studio.theme.more': 'More settings',
  'studio.theme.pick': 'Pick a colour: {name}',
  'studio.theme.default': 'Default: {value}',
  'studio.theme.baseline': 'Host value: {value}',
  'studio.theme.low-contrast': 'Low contrast against {other}.',
  'studio.theme.invalid.color': 'Enter a colour, such as #154a9e.',
  'studio.theme.invalid.length': 'Enter a length, such as 8px or 0.5rem.',
  'studio.theme.invalid.time': 'Enter a time, such as 150ms or 0.2s.',
  'studio.theme.invalid.number': 'Enter a number, such as 1.5.',
  'studio.theme.invalid.font-family': 'Enter font names separated by commas.',

  // The values, resolved through the frozen maps in `../preview/preferences.js` and never
  // through a key built out of a value (C-9). "Not reduced" rather than "Normal": the
  // reduced-motion preference has two states and neither of them is the normal one.
  'studio.preview.motion.reduced': 'Reduced',
  'studio.preview.motion.full': 'Not reduced',
  'studio.preview.contrast.no-preference': 'No preference',
  'studio.preview.contrast.more': 'More',
  'studio.preview.contrast.less': 'Less',
  'studio.preview.contrast.custom': 'Custom',

  // E5 — the publish gate (MIGRATE-044, MIGRATE-045).
  //
  // THE PRIMARY CALL TO ACTION, and the only accent-filled control on screen
  // (UI-SPEC L-0). "Publish content" rather than "Publish", because the button is the
  // one place the author is told what the irreversible act is about.
  'studio.publish.cta': 'Publish content',
  // The one thing announced about a successful attempt. The refusal announces itself.
  'studio.publish.published': 'Content published.',

  // `{n}` is filled by the resolver, which also selects the plural category.
  'studio.publish.refusal.heading.one': 'Cannot publish yet: {n} field needs a value',
  'studio.publish.refusal.heading.other': 'Cannot publish yet: {n} fields need a value',
  // WHY THOSE FIELDS ARE SUDDENLY REQUIRED, said plainly. Without the middle clause an
  // author reads the refusal as the studio having changed its mind about content they
  // published last week — which is very nearly what happened, and the sentence is the
  // difference between that and a defect they will report.
  'studio.publish.refusal.body':
    'This content was written for an older version of the widget. These fields were added since then, have no default, and are required. Fill them in, then publish.',
  // A field inside a repeated item names the item, because "Weight" three times over
  // is a list an author cannot act on.
  'studio.publish.refusal.entry.inItem': '{label} in {item}',

  // The widget's own check refused the content (LIFECYCLE-031). Its messages are the widget's
  // words, so the heading says whose verdict it is and the body says what it means for learners.
  'studio.publish.widgetRefusal.heading.one':
    "Cannot publish yet: the widget can't use {n} setting",
  'studio.publish.widgetRefusal.heading.other':
    "Cannot publish yet: the widget can't use {n} settings",
  'studio.publish.widgetRefusal.body':
    "The widget checked these settings and can't show them to learners. Fix each one, then publish.",
  // When no problem names a field — the check failed, had not loaded, or refused the content as
  // a whole — "N settings" would count things the author cannot find, so the refusal says this.
  'studio.publish.widgetRefusal.unplaced.heading':
    'Cannot publish yet: the widget did not accept these settings',
  'studio.publish.widgetRefusal.unplaced.body':
    "Learners can't see this content until the widget accepts it. The reason is below.",
  // One entry: the field, then the widget's message about it.
  'studio.publish.widgetRefusal.entry': '{label}: {message}',
  // The check threw or answered in a shape the protocol does not allow: a refusal, never a pass.
  'studio.publish.widgetRefusal.failed': 'The widget could not check these settings ({reason}).',

  // Controls.
  'studio.enum.unset': 'Not set',
  'studio.assetRef.pick': 'Choose an asset',
  'studio.assetRef.unavailable': 'Asset picking is not available in this build of the studio yet.',

  // The field-error templates. `{label}` is the field's own resolved label, so the
  // message names the field the way the form does.
  'studio.error.required': '{label} is required.',
  'studio.error.urlScheme':
    '{label} must be a link starting with https://. Links using other schemes are not allowed. That includes files on your own machine.',
  'studio.error.assetAttribution':
    '{label} points at an asset with no attribution recorded. Add an attribution entry for this asset before publishing.',
  'studio.error.invalid': '{label} is not valid: {reason}',
  // A custom field whose value is an object or a list and is not acceptable. The validator's
  // sentence would name a JSON property the author never saw; the control drew them something else.
  'studio.error.customValue': '{label} is not valid.',
});
