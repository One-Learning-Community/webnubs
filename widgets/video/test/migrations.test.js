// The video's migration to revision 2 (MIGRATE-001..005): times move to the settings, which a
// migration cannot fill because it cannot read the entry's slots.

import { describe, expect, it } from 'vitest';
import { migrations } from '../migrations.js';
import schema from '../form-schema.json' with { type: 'json' };

describe('the video migrations', () => {
  it('has one record, producing the revision the schema declares', () => {
    expect(migrations.map((record) => record.version)).toEqual([schema.configVersion]);
    expect(migrations[0].lossy).toBe(false);
  });

  it('keeps the video and adds an empty intermission list', () => {
    const v1 = { provider: 'youtube', videoId: 'dQw4w9WgXcQ', title: 'T' };
    expect(migrations[0].migrate(v1)).toEqual({ ...v1, intermissions: [] });
  });
});
