// The feedback region and the per-option markers: what a learner sees after they submit.
//
// READING ORDER IS SCORE LINE, THEN VERDICT, THEN THE AUTHOR'S RANGE FEEDBACK (UI-SPEC
// A-12), and the order is an argument rather than a layout preference. The score is the
// fact, the verdict is the consequence of the fact, and the author's copy is the
// elaboration. Reversing any two of those makes a learner read a judgement before they know
// what it was a judgement of.
//
// THE VERDICT NEVER EDITORIALISES (UI-SPEC C-4). The two strings are the plain ones and they
// come from the catalog. A widget that congratulates cannot be localised without a tone
// decision in every language, and a learner who failed does not want a compliment. The place
// for something warmer is the author's range feedback, in the author's words.
//
// PER-OPTION STATE CARRIES ALL THREE OF A GLYPH, A VISIBLE TEXT LABEL, AND A FILL (UI-SPEC
// C-3, WCAG 1.4.1). Remove all colour from this widget and every option's state is still
// readable, because the words are on the screen. The label is VISIBLE TEXT and specifically
// not an accessible-name attribute standing in for absent text: an attribute is invisible to
// sighted learners, drifts from the catalog, and is the standard way a marker ends up
// untranslated. The glyph is decorative beside it and is hidden from the accessibility tree,
// so the words are announced once rather than twice.
//
// THE THIRD MARKER IS THE ONE IMPLEMENTATIONS FORGET AND THE ONE A LEARNER MOST NEEDS: a
// correct answer they did NOT choose. Without it a learner sees which of their choices were
// wrong and never learns which answer was right, which is the entire value of showing the
// breakdown at all.
//
// THE SUCCESS COLOUR IS NOT GREEN, AND THE ABSENCE IS AN ACCESSIBILITY DECISION RATHER THAN A
// CONSISTENCY ONE. Red against green is the single worst pairing available: a correct and
// incorrect distinction carried by those two hues is invisible to a large minority of men.
// Correct takes `--wn-success`, a petrol blue that stays apart from the danger red under every
// simulated deficiency, and the icon and the word carry the result as well.
//
// THIS MODULE IMPORTS `lit` AND NOTHING ELSE. Every display string arrives already resolved
// from the caller's catalog: a literal here would be an untranslatable string in a component,
// and this is the file where the temptation is strongest because the words are short.

import { html, nothing } from 'lit';
import { icon } from '@webnubs/widget-base/lit';

/**
 * The three states an option can be in after submit, and the catalog key each resolves
 * through.
 *
 * A null-prototype map indexed only after a membership test, on the same terms as every
 * other keyed lookup in this widget: the key here is derived from content, and against an
 * ordinary object literal `constructor` and `toString` both resolve to something inherited.
 *
 * There is deliberately no fourth entry. An option that is neither correct nor chosen is
 * unremarkable, and marking it "not the answer, and you did not pick it" would put a label
 * on every row of a long question and drown the three that mean something.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const MARKER_KEYS = Object.freeze(
  Object.assign(Object.create(null), {
    correct: 'marker.correct',
    missed: 'marker.missed',
    incorrect: 'marker.incorrect',
  }),
);

/**
 * Which marker an option carries, or none.
 *
 * @param {boolean} isCorrect Whether the content says this option is a key.
 * @param {boolean} isSelected Whether the learner chose it.
 * @returns {string|null} One of the keys of {@link MARKER_KEYS}, or `null`.
 */
export function markerKindFor(isCorrect, isSelected) {
  if (isCorrect === true && isSelected === true) return 'correct';
  if (isCorrect === true) return 'missed';
  if (isSelected === true) return 'incorrect';
  return null;
}

/**
 * The three glyphs, as distinct SHAPES rather than as one shape in three colours: a ringed
 * check, a dashed ring with a check, and a ringed cross, from widget-base's shared icon set so
 * they match every other widget's. Each is hidden from the accessibility tree because the
 * visible text beside it says the same thing, and each is distinguishable in a greyscale
 * screenshot, which is the test worth applying to them.
 *
 * @type {Readonly<Record<string, string>>}
 */
const GLYPHS = Object.freeze(
  Object.assign(Object.create(null), {
    correct: 'circle-check',
    missed: 'circle-check-dashed',
    incorrect: 'circle-x',
  }),
);

/** The shared status tone each marker takes. */
const TONES = Object.freeze(
  Object.assign(Object.create(null), {
    correct: 'success',
    missed: 'success',
    incorrect: 'danger',
  }),
);

/**
 * One per-option marker: glyph, then visible text.
 *
 * The label is passed in already resolved. This module never reads a catalog and never holds
 * a display literal, so the marker cannot be the place an English word survives a
 * translation pass.
 *
 * @param {string|null} kind One of the keys of {@link MARKER_KEYS}, or `null` for no marker.
 * @param {string} label The resolved display string.
 * @returns {unknown} A Lit template, or the `nothing` sentinel.
 */
export function renderMarker(kind, label) {
  if (typeof kind !== 'string' || !Object.hasOwn(GLYPHS, kind)) return nothing;

  return html`
    <span class="marker marker--${kind} wn-status wn-status--${TONES[kind]}">
      ${icon(GLYPHS[kind])}
      <span class="marker-text">${label}</span>
    </span>
  `;
}

/**
 * The feedback region.
 *
 * NOT RENDERED AT ALL BEFORE THE FIRST SUBMIT — that is the caller's decision and this
 * function is simply not called. An empty region, or a placeholder, would occupy the space
 * where a result goes and tell a learner nothing about whether they have one.
 *
 * THE REGION CARRIES THE TAB STOP RATHER THAN THE VERDICT INSIDE IT, and the reason is the
 * reading order above. `F-2` puts the widget's own focus method on the feedback region's
 * heading after submit; focusing the verdict element would land a screen-reader user PAST the
 * score line, which A-12 requires them to hear first. Focusing the region is what puts them
 * at the start of score, verdict, elaboration. It is a negative tab index, so it is reachable
 * by the widget's `focus()` and is not a stop a learner tabs into by accident.
 *
 * NO LIVE-REGION ROLE APPEARS HERE AND NONE MAY. `A11Y-005` forbids a widget creating a live
 * region, including through a role carrying implicit live semantics — `status` and `alert`
 * are both that role wearing a different name. The announcement goes through the host's
 * single region, which the caller reaches through the granted service.
 *
 * The verdict is omitted when no pass threshold is in force. Rendering "Not passed" where
 * nobody configured a threshold would assert a failure nobody defined, and it would do it on
 * a widget whose content deliberately declined to say what passing means.
 *
 * @param {object} parts
 * @param {string} parts.regionId The identifier the option group's description points at.
 * @param {string} parts.scoreLine The resolved `{correct} of {total} correct` line.
 * @param {string|null} parts.verdict The resolved verdict, or `null` when no threshold is in
 *   force.
 * @param {boolean|null} [parts.passed] Whether the verdict is a pass, which colours the line and
 *   picks its icon; `null` (no threshold) leaves it uncoloured and without an icon.
 * @param {unknown} parts.band The author's range feedback, already rendered, or `nothing`.
 * @returns {unknown} A Lit template.
 */
export function renderFeedbackRegion({ regionId, scoreLine, verdict, passed = null, band }) {
  const tone = passed === null ? '' : passed ? 'wn-feedback--success' : 'wn-feedback--danger';
  return html`
    <div class="feedback wn-feedback ${tone}" part="feedback" id=${regionId} tabindex="-1">
      ${passed === null ? nothing : icon(passed ? 'circle-check' : 'circle-x')}
      <div class="feedback-text">
        <p class="score-line">${scoreLine}</p>
        ${
          typeof verdict === 'string' && verdict !== ''
            ? html`<p class="verdict wn-feedback__title" part="verdict">${verdict}</p>`
            : nothing
        }
        ${
          band === nothing || band === null || band === undefined
            ? nothing
            : html`<div class="band wn-feedback__body">${band}</div>`
        }
      </div>
    </div>
  `;
}

/**
 * The single announcement a submit produces.
 *
 * ONE STRING AND ONE CALL. `A11Y-007` forbids two announcements in the same task and
 * `A11Y-006` fixes their order, so composing the score and the verdict into one message is
 * not a convenience — two calls would be two mutations of the accessibility tree in one task
 * and the first would never be spoken.
 *
 * The author's range feedback is deliberately NOT announced. It is block Markdown and may be
 * several paragraphs and a list; flattening it into a live-region message produces a wall of
 * speech a learner cannot navigate, and it is already in the reading order of the region the
 * announcement is telling them about.
 *
 * @param {string} scoreLine
 * @param {string|null} verdict
 * @returns {string}
 */
export function feedbackAnnouncement(scoreLine, verdict) {
  const parts = [scoreLine];
  if (typeof verdict === 'string' && verdict !== '') parts.push(verdict);
  return parts.join('. ');
}
