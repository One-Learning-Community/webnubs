// webnubs-matching: the pairs as authored, the answer bank, judging, and the state key. Pure, with no
// DOM, so every rule here is unit-tested in node (test/pairs.test.mjs).
//
// THE BANK IS SEEDED BY THE ANSWERS AND DISTRACTORS ONLY. Editing a prompt's prose neither
// reshuffles the bank nor discards a learner's work; editing an answer or a distractor does both,
// because a stored entry index would then name a different answer.

import { readOwn } from '@webnubs/widget-base/state';
import { seededShuffle } from '@webnubs/widget-base/slots';

const text = (item, key) => {
  const value = readOwn(item, key);
  return typeof value === 'string' ? value : '';
};

/**
 * The pairs, one per authored item, read as own members. An unreadable item keeps its place as
 * empty text, so indices stay aligned; the schema gate refuses such a config before it renders.
 *
 * @param {unknown} config
 * @returns {{prompt: string, answer: string}[]}
 */
export function readPairs(config) {
  const pairs = readOwn(config, 'pairs');
  if (!Array.isArray(pairs)) return [];
  return Array.from({ length: pairs.length }, (_, index) => {
    const item = readOwn(pairs, String(index));
    return { prompt: text(item, 'prompt'), answer: text(item, 'answer') };
  });
}

/**
 * The distractors' text, read as own members, empty ones dropped.
 *
 * @param {unknown} config
 * @returns {string[]}
 */
export function readDistractors(config) {
  const distractors = readOwn(config, 'distractors');
  if (!Array.isArray(distractors)) return [];
  return Array.from({ length: distractors.length }, (_, index) =>
    text(readOwn(distractors, String(index)), 'text'),
  ).filter((value) => value !== '');
}

/**
 * The answer bank: every pair's answer, then the distractors, in an order fixed by them.
 *
 * @param {string[]} answers
 * @param {string[]} distractors
 * @returns {string[]}
 */
export function buildAnswerBank(answers, distractors) {
  return seededShuffle([...answers, ...distractors], JSON.stringify([answers, distractors]));
}

/**
 * Whether an entry's text is a pair's answer: exact, apart from Unicode form. These are the
 * author's own words on both sides, so case counts.
 *
 * @param {string} entryText
 * @param {string} answer
 */
export function isMatch(entryText, answer) {
  return entryText.normalize('NFC') === answer.normalize('NFC');
}

/**
 * What a stored record is made against: which answer each pair wants, and which answer each
 * entry index names.
 *
 * @param {string[]} answers
 * @param {string[]} bank
 */
export function stateKeyFor(answers, bank) {
  return JSON.stringify([answers, bank]);
}
