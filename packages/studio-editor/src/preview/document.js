// What the preview is allowed to show, and whether what it is showing is still the
// author's document. Two pure things, and the component only renders them.
//
// D-21 IS TWO OBLIGATIONS THAT PULL AGAINST EACH OTHER, AND THIS FILE IS WHERE THEY
// ARE RECONCILED. The preview must not silently show stale content, and it must not
// flash errors mid-keystroke. Held as two separate rules they have to be kept in step
// by hand, and the first time they disagree the preview is wrong in one of the two
// directions with nothing reporting it. They are delivered here as consequences of
// ONE invariant instead:
//
//     THE NOTICE IS PRESENT IF AND ONLY IF THE MOUNTED DOCUMENT DIFFERS FROM THE
//     DOCUMENT THE AUTHOR NOW HAS.
//
//   - Never silently stale, because the instant the mounted document stops being the
//     author's document — the first keystroke of any edit — the two differ.
//   - No flicker, because nothing MOUNTS between settle moments, so within one field
//     visit the answer can change at most once.
//
// IT IS A COMPARISON AND NOT A DIRTY FLAG, WHICH IS THE ONE DESIGN CHOICE HERE WORTH
// ARGUING. A flag set on the first keystroke is cheaper, reads the same in every
// ordinary case, and is wrong about the case an author actually hits: typing a
// character and deleting it again. The author has changed nothing, the document is
// identical to the mounted one, and a flag would keep claiming otherwise until the
// next blur — telling somebody their preview is out of date when it is not. A
// comparison cannot make that claim, because there is nothing to be out of date with.
//
// THE VALIDATION IS NOT PART OF THE PREDICATE AND THE SEPARATION IS S-1 AND S-2. The
// predicate above is evaluated on EVERY change, because it is a comparison of two
// values already in hand and costs nothing. {@link materialisePreviewDocument} — which
// validates — is called only at a SETTLE MOMENT, of which the studio already has
// exactly two: field blur and publish attempt. There is no debounce, no timer and no
// interval anywhere in this unit: a number here would need a unit, a rounding rule, a
// justification and a test that sleeps, and `03-UI-SPEC.md` A-5 already decided when a
// verdict exists.
//
// THE VALIDATOR IS REACHED THROUGH `../validate-field.js` AND NOT DIRECTLY, and that
// is a checked property rather than a preference: `test/live-region.test.js` walks this
// package for `@webnubs/content-validate`'s specifier and asserts it appears in exactly
// one file. That file's header gives the reason — a second call site is a second
// opportunity to construct a verdict differently, and a studio that accepts what the
// viewer refuses is FORM-026 broken along an axis nobody tests.
//
// This module imports `../needs-attention.js` and `../validate-field.js`. Both are
// relative, neither resolves an address, and nothing here fetches.

import { deriveNeedsAttention } from '../needs-attention.js';
import { validateField } from '../validate-field.js';

/**
 * The document the author now has, and whether the preview may mount it.
 *
 * A RECORD RATHER THAN A THROW OR A BOOLEAN. `migration-chain.js`'s `summariseChain`
 * is the nearest analog in spirit and the same reasoning applies: a small frozen
 * record can be rendered by a component that makes no decisions, and a function that
 * threw would make an invalid document — the ordinary condition of authoring — an
 * exceptional one.
 *
 * `renderable` IS S-5, AND S-5 IS THE STRONGEST FORM OF "NO FLASHING ERRORS": the
 * widget is never handed a document that does not validate, so the widget's own error
 * state is not made rare, it is made UNREACHABLE. A half-typed card with no identifier
 * and an image with no description yet are both normal, and both would put a
 * conformant widget into its schema-error notice if the host pushed them.
 *
 * AN ABSENT OR UNUSABLE FORM SCHEMA MAKES EVERY DOCUMENT UNRENDERABLE, and that is the
 * honest answer rather than a gap. `@webnubs/content-validate` reports `valid: false`
 * for a schema it cannot use, and a host that mounted anyway would be handing a third
 * party's element a shape nobody checked in order to avoid an empty panel.
 *
 * @param {{materialise: (pointer: string) => unknown, state: {errors: object}}} editor
 *   The editor context. Read through, never written to.
 * @param {unknown} formSchema The widget's `form-schema.json`, parsed.
 * @param {unknown} [metadata] The content envelope's `metadata` block.
 *
 *   OMITTING IT MAKES THE ACCEPTANCE TEST REFUSE DOCUMENTS THAT ARE CORRECT, and it did:
 *   this argument arrived in an earlier change, when the first real widget went on the stage and the
 *   panel said "nothing to preview yet" about a deck that validates. FORM-025 and
 *   ENVELOPE-030 make an asset reference acceptable only when some attribution entry names
 *   the same address in `source`, so a whole-document check run without the attribution
 *   block reports a false absence on every image an author has attributed properly — and
 *   S-5 then does exactly what it is supposed to do with an invalid document, which is
 *   mount nothing, forever. `validate-field.js` carries the same warning on its own
 *   parameter and `apps/studio-harness/src/editor-seam.js` repeats it; the preview was the
 *   one caller that had not read it.
 * @returns {Readonly<{document: unknown, renderable: boolean, incomplete: boolean}>}
 *   This function does not throw.
 */
export function materialisePreviewDocument(editor, formSchema, metadata) {
  const document = editor.materialise('');

  if (!hasContent(document)) {
    return Object.freeze({ document, renderable: false, incomplete: false });
  }

  return Object.freeze({
    document,
    renderable: validateField(formSchema, document, metadata).valid,
    incomplete: hasOutstanding(editor, document, formSchema),
  });
}

/**
 * Whether the preview is showing something other than what the author has.
 *
 * @param {unknown} current The document the author now has.
 * @param {unknown} mounted The document currently on the element, or `null`.
 * @returns {boolean}
 */
export function isPreviewStale(current, mounted) {
  return !sameDocument(current, mounted);
}

/**
 * Whether the studio holds a reason the author can act on (S-4).
 *
 * TWO SOURCES BECAUSE THERE ARE TWO KINDS OF HOLE AND THE STUDIO ALREADY SEPARATES
 * THEM. `state.errors` is "this value is not acceptable", populated only on blur and
 * on submit; `deriveNeedsAttention` is "there is no value here at all", which
 * MIGRATE-040 defines and `needs-attention.js` argues is a different question. Either
 * one means the form is showing the author something to fix, so the notice can point
 * at the form; neither one means the notice may carry a count (C-4).
 *
 * NEITHER READ HAPPENS ON A KEYSTROKE. This is called only from
 * {@link materialisePreviewDocument}, which is called only at a settle moment, which
 * is what makes the variant constant within one field visit for free.
 *
 * @param {{state: {errors: object}}} editor
 * @param {unknown} document
 * @param {unknown} formSchema
 * @returns {boolean}
 */
function hasOutstanding(editor, document, formSchema) {
  if (Object.keys(editor.state.errors).length > 0) return true;
  return deriveNeedsAttention(document, formSchema).length > 0;
}

/**
 * Whether two documents are the same document.
 *
 * STRUCTURAL AND KEY-ORDER-INSENSITIVE, RATHER THAN A SERIALISATION COMPARISON. The
 * one-line version of this function is `JSON.stringify(a) === JSON.stringify(b)`, and
 * it answers "different" for two objects that differ only in the order their keys were
 * written — which is a thing `materialise` can produce, because it applies edits by
 * pointer onto a clone and a key added by an edit lands where the edit put it. A
 * comparison that reported a re-ordering as a change would put the staleness notice on
 * screen with nothing to change back to, which is the failure mode the whole
 * comparison-not-a-flag argument exists to avoid, arriving through the comparison
 * instead of through the flag.
 *
 * TOTAL OVER JSON. Both arguments come from `materialise`, which clones through plain
 * JSON structures, so there are no cycles to guard against and no class instances to
 * mis-compare. `null` is handled before the `typeof` test because `typeof null` is
 * `'object'` and every other branch would then read a property off it.
 *
 * @param {unknown} a
 * @param {unknown} b
 * @returns {boolean}
 */
function sameDocument(a, b) {
  if (a === b) return true;
  if (a === null || b === null) return false;
  if (typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;

  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((key) => key in b && sameDocument(a[key], b[key]));
}

/**
 * Whether there is a document to show at all (S-8).
 *
 * THE WEAKER HALF OF THE ACCEPTANCE TEST, AND IT STILL EARNS ITS PLACE beside the
 * validation above. An empty object may well satisfy a permissive schema, and a widget
 * handed no configuration renders blank — a blank widget reads as broken rather than
 * as "you have not written anything yet". Keeping the element out of the document also
 * keeps the page's shadow-root count at zero until the preview has a reason to exist.
 *
 * @param {unknown} document
 * @returns {boolean}
 */
function hasContent(document) {
  return (
    document !== null &&
    typeof document === 'object' &&
    Object.keys(/** @type {object} */ (document)).length > 0
  );
}
