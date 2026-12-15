// The class names true-false's markup carries, computed once for both builds (Lit here, Solid in
// webnubs-true-false-solid), because the two must render the same markup: the interchange test
// compares them byte for byte. The names are widget-base's shared look (`./ui`): answer rows,
// drawn radios, the feedback line. This module imports nothing.

/**
 * An option row's classes: chosen before checking is `is-selected`; after checking, the chosen
 * row is `is-correct` or `is-incorrect`.
 *
 * @param {{chosen: boolean, checked: boolean, correct: boolean}} state
 */
export function optionClass({ chosen, checked, correct }) {
  if (!chosen) return 'option wn-option';
  if (!checked) return 'option wn-option is-selected';
  return `option wn-option ${correct ? 'is-correct' : 'is-incorrect'}`;
}

/** The drawn radio's classes. @param {boolean} chosen */
export const markClass = (chosen) =>
  chosen ? 'mark wn-mark wn-mark--radio is-on' : 'mark wn-mark wn-mark--radio';

/** The feedback line's classes. @param {boolean} correct */
export const feedbackClass = (correct) =>
  `feedback wn-feedback ${correct ? 'wn-feedback--success' : 'wn-feedback--danger'}`;

/** The feedback line's icon name. @param {boolean} correct */
export const feedbackIcon = (correct) => (correct ? 'circle-check' : 'circle-x');
