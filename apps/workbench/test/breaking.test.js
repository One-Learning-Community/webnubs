// An edit to the settings that breaks variations that worked before it.
import { describe, expect, it } from 'vitest';

import { breakingWarning, createBreakingTracker, newlyBroken } from '../src/variations/breaking.js';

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

describe('the breaking tracker', () => {
  const start = () => {
    const tracker = createBreakingTracker();
    tracker.observe({ hash: 'h1', checks: 'c0', invalid: [] });
    return tracker;
  };

  it('counts an edit made on the page, whose new checks arrive after the save reply', () => {
    const tracker = start();
    // The save's reply moves the hash; the checks are still the old ones.
    expect(tracker.observe({ hash: 'h2', checks: 'c0', invalid: [] })).toEqual([]);
    // The watcher's push brings the new checks.
    expect(tracker.observe({ hash: 'h2', checks: 'new', invalid: ['fresh'] })).toEqual(['fresh']);
  });

  it('counts an edit made elsewhere, which brings hash and checks together', () => {
    const tracker = start();
    expect(tracker.observe({ hash: 'h2', checks: 'new', invalid: ['fresh'] })).toEqual(['fresh']);
  });

  it('does not blame the settings for a variation edited into breaking', () => {
    const tracker = start();
    expect(tracker.observe({ hash: 'h1', checks: 'new', invalid: ['fresh'] })).toEqual([]);
  });

  it('forgets a variation once it fits again', () => {
    const tracker = start();
    tracker.observe({ hash: 'h2', checks: 'a', invalid: ['fresh'] });
    expect(tracker.observe({ hash: 'h3', checks: 'b', invalid: [] })).toEqual([]);
  });
});
