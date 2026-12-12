// An edit to the settings that breaks variations that worked before it.
import { describe, expect, it } from 'vitest';

import { breakingWarning, newlyBroken } from '../src/variations/breaking.js';

describe('newlyBroken', () => {
  it('lists the variations that fit before and do not now', () => {
    expect(newlyBroken(['old'], ['old', 'fresh', 'answered'])).toEqual(['answered', 'fresh']);
  });

  it('ignores variations that were already broken', () => {
    expect(newlyBroken(['old'], ['old'])).toEqual([]);
  });
});

describe('breakingWarning', () => {
  it('names how many broke and what to do', () => {
    expect(breakingWarning(['fresh', 'answered'])).toEqual({
      tone: 'bad',
      text: 'This change breaks 2 variations. Content already written for this widget may break too: bump configVersion and add a migration (see packages/migrate/README.md).',
    });
  });

  it('says one variation in the singular', () => {
    expect(breakingWarning(['fresh']).text).toMatch(/^This change breaks 1 variation\./);
  });

  it('is nothing when nothing broke', () => {
    expect(breakingWarning([])).toBeNull();
  });
});
