// Every code the viewer can refuse a widget with has a sentence in the author catalog.
//
// The author notice looks its cause sentence up by `error.code`. A code added later without a
// sentence would quietly fall back to the general one, and the author would lose the very
// hint this catalog exists for. Scanning the source keeps the two in step.

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const CLASSES = ['WidgetIntegrityError', 'WidgetLoadError', 'WidgetContractError', 'OriginResolutionError'];

function sources(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? sources(join(dir, entry.name)) : entry.name.endsWith('.js') ? [join(dir, entry.name)] : [],
  );
}

/** Codes passed as the first argument of a refusal constructor, on its line or the next. */
function raisedCodes() {
  const codes = new Set();
  const call = new RegExp(`new (?:${CLASSES.join('|')})\\(\\s*'([^']+)'`, 'g');
  // A refusal that is a plain Error carries its code as `Object.assign(new Error(...), { code: '...' })`.
  const assigned = /\{ code: '([^']+)' \}/g;
  for (const file of sources(SRC)) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(call)) codes.add(match[1]);
    for (const match of text.matchAll(assigned)) codes.add(match[1]);
  }
  return [...codes].sort();
}

const author = JSON.parse(readFileSync(join(SRC, 'i18n/en-author.json'), 'utf8'));
const learner = JSON.parse(readFileSync(join(SRC, 'i18n/en.json'), 'utf8'));

describe('notice causes', () => {
  const codes = raisedCodes();

  it('finds the codes the viewer raises', () => {
    expect(codes.length).toBeGreaterThanOrEqual(15);
    expect(codes).toContain('import-failed');
    expect(codes).toContain('hash-mismatch');
    expect(codes).toContain('not-installed');
    expect(codes).toContain('unconfigured-origin');
  });

  it('gives every raised code a cause sentence in the author catalog', () => {
    const missing = codes.filter((code) => !Object.hasOwn(author, `viewer/mount/cause/${code}`));
    expect(missing).toEqual([]);
  });

  it('has a general cause for anything else', () => {
    expect(typeof author['viewer/mount/cause/other']).toBe('string');
  });

  it('keeps every cause out of the learner catalog', () => {
    expect(Object.keys(learner).filter((key) => key.startsWith('viewer/mount/cause/'))).toEqual([]);
  });
});
