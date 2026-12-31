// What the editor says when it refuses, and how a refusal names its fields. Plain functions, so
// node can test them.
//
// TWO VOICES, ONE LIST. The editor writes the sentence for a refusal it made itself, listed
// below. A refusal the host's server made (a stale version, a lost session, its own validator)
// arrives with the host's own sentence in `problems.message`, because only the host knows what
// its reasons mean. Either way the list underneath names each field the way the form does.
//
// The sentences are English literals, as grout-host's author page had them: the studio's chrome
// resolves through its catalog, and these few lines are the editor's, not the studio's.

import { labelKeyAt } from './document.js';

/** The reasons the editor refuses for itself, as a closed set. */
export const EDITOR_REASONS = Object.freeze({
  notOpen: 'not-open',
  empty: 'empty',
  notUpgraded: 'not-upgraded',
  themeInvalid: 'theme-invalid',
  invalidHere: 'invalid-here',
  typeFailed: 'type-failed',
  policies: 'policies',
  structure: 'structure',
  agreement: 'agreement',
});

/**
 * One sentence per reason the editor refuses for itself. Each says that nothing was saved.
 *
 * @param {string} reason
 * @param {{widget?: string}} [about] the widget the refusal is about, by the name the author sees
 * @returns {string}
 */
export function editorSentence(reason, about = {}) {
  switch (reason) {
    case EDITOR_REASONS.notOpen:
      return 'The settings are not open yet, so there is nothing to save. Nothing was saved.';
    case EDITOR_REASONS.empty:
      return 'Choose a widget first. Nothing was saved.';
    case EDITOR_REASONS.notUpgraded:
      return 'These settings could not be updated to the installed version of the widget, so they cannot be saved as they are. Nothing was saved.';
    case EDITOR_REASONS.themeInvalid:
      return 'A theme value is marked as not valid. Nothing was saved. Fix or reset it in the Theme section, then try again.';
    case EDITOR_REASONS.invalidHere:
      return 'Some fields are not valid. Nothing was saved. Fix the fields listed here, then try again.';
    case EDITOR_REASONS.typeFailed:
      if (about.widget) return `The widget “${about.widget}” could not be loaded, so its settings cannot be checked. Nothing was saved.`;
      return 'One of the widgets in this content could not be loaded, so its settings cannot be checked. Nothing was saved.';
    case EDITOR_REASONS.policies:
      return 'A container needs a Scoring and a Skipped choice under Children. Nothing was saved.';
    case EDITOR_REASONS.structure:
    case EDITOR_REASONS.agreement:
      return 'The widgets in this content do not fit together as they are. Nothing was saved. The problem is listed here.';
    default:
      return `The editor refused to save this (${reason}). Nothing was saved.`;
  }
}

/**
 * A refusal's problems, each named the way the form names its field (FORM-034: never blank).
 *
 * A pointer the schema does not know is listed by the pointer itself rather than dropped: a
 * refusal that silently loses a problem leaves the author nothing to fix.
 *
 * @param {Array<{pointer: string, message: string}>} problems
 * @param {object | null} formSchema
 * @param {(key: string) => string} resolve The field catalog resolver.
 * @returns {Array<{index: number, pointer: string, text: string}>}
 */
export function namedProblems(problems, formSchema, resolve) {
  return (Array.isArray(problems) ? problems : []).map((problem, index) => {
    const pointer = typeof problem?.pointer === 'string' ? problem.pointer : '';
    const message = typeof problem?.message === 'string' ? problem.message : '';
    if (pointer === '') return { index, pointer, text: message };
    const key = formSchema === null ? null : labelKeyAt(formSchema, pointer);
    return { index, pointer, text: `${key === null ? pointer : resolve(key)}: ${message}` };
  });
}
