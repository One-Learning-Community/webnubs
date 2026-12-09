// webnubs-fill-blanks: the passage's blank markers, answer matching and the word bank. Pure, with
// no DOM, so every rule here is unit-tested in node (test/blanks.test.mjs).
//
// A blank is `{{answer|alternative|…}}`. The first alternative is the canonical answer: the
// word the bank shows, and the answer `showAnswers` reveals. `\{{` is a literal `{{`. Inside a
// marker the text is plain (no Markdown), `|` always separates alternatives, and there is no
// escape for it. The passage is split HERE, before Markdown, so emphasis or a link cannot span
// a blank.

import { seededShuffle } from '@webnubs/widget-base/slots';

// The shuffle is the shared runtime's (`@webnubs/widget-base/slots`); it is re-exported so the
// bank's order stays reachable from here.
export { seededShuffle };

const OPEN = '{{';
const CLOSE = '}}';

/**
 * @typedef {{kind: 'text', text: string} | {kind: 'blank', index: number, answers: string[]}} Segment
 */

/**
 * Split a passage into text segments and blanks, or say why it cannot be.
 *
 * @param {string} passage
 * @returns {{ok: true, segments: Segment[], blanks: string[][]}
 *   | {ok: false, reason: 'no-blanks' | 'unclosed' | 'empty-blank'}}
 */
export function parsePassage(passage) {
  const segments = [];
  const blanks = [];
  let text = '';
  let at = 0;
  while (at < passage.length) {
    if (passage.startsWith(`\\${OPEN}`, at)) {
      text += OPEN;
      at += OPEN.length + 1;
      continue;
    }
    if (!passage.startsWith(OPEN, at)) {
      text += passage[at];
      at += 1;
      continue;
    }
    const end = passage.indexOf(CLOSE, at + OPEN.length);
    if (end === -1) return { ok: false, reason: 'unclosed' };
    const answers = passage
      .slice(at + OPEN.length, end)
      .split('|')
      .map((answer) => answer.trim())
      .filter((answer) => answer !== '');
    if (answers.length === 0) return { ok: false, reason: 'empty-blank' };
    if (text !== '') segments.push({ kind: 'text', text });
    text = '';
    segments.push({ kind: 'blank', index: blanks.length, answers });
    blanks.push(answers);
    at = end + CLOSE.length;
  }
  if (text !== '') segments.push({ kind: 'text', text });
  if (blanks.length === 0) return { ok: false, reason: 'no-blanks' };
  return { ok: true, segments, blanks };
}

/**
 * The comparable form of an answer or a response: NFC, trimmed, inner whitespace collapsed to
 * one space, and case folded unless `caseSensitive`. Accents are never folded.
 *
 * @param {string} value
 * @param {{caseSensitive: boolean}} options
 */
export function normalise(value, { caseSensitive }) {
  const collapsed = value.normalize('NFC').trim().replace(/\s+/gu, ' ');
  return caseSensitive ? collapsed : collapsed.toLocaleLowerCase('und');
}

/**
 * Whether a response matches any of a blank's answers. An empty response never matches.
 *
 * @param {string} response
 * @param {string[]} answers
 * @param {{caseSensitive: boolean}} options
 */
export function matches(response, answers, options) {
  const given = normalise(response, options);
  if (given === '') return false;
  return answers.some((answer) => normalise(answer, options) === given);
}

/**
 * The word bank: each blank's FIRST answer (so one passage is valid in both presentations),
 * plus the distractors, shuffled by the passage.
 *
 * @param {string[][]} blanks
 * @param {string[]} distractors
 * @param {string} seedText
 * @returns {string[]}
 */
export function buildBank(blanks, distractors, seedText) {
  return seededShuffle([...blanks.map((answers) => answers[0]), ...distractors], seedText);
}
