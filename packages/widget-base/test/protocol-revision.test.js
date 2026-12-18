// The revision a widget announces is the specification's own, read from `spec/README.md`.
// It drifted one minor behind the spec twice (0.6 → 0.7, then 0.7 → 0.8) and both times
// nothing failed, because a stale announcement still connects. This is what fails now.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PROTOCOL_REVISION } from '../src/codes.js';

const readme = readFileSync(
  fileURLToPath(new URL('../../../spec/README.md', import.meta.url)),
  'utf8',
);

describe('PROTOCOL_REVISION', () => {
  it("is the specification's version, as spec/README.md states it", () => {
    const stated = readme.match(/^\*\*Version:\*\* `([^`]+)`/m)?.[1];
    expect(stated).toBeDefined();
    expect(PROTOCOL_REVISION).toBe(stated);
  });
});
