// The container's migration to revision 2 (MIGRATE-001..005): from no settings to an empty steps
// list, which a host then reports slot by slot until an editor places them (ENVELOPE-048).

import { describe, expect, it } from 'vitest';
import { migrations } from '../migrations.js';
import schema from '../form-schema.json' with { type: 'json' };

describe('the container migrations', () => {
  it('has one record, producing the revision the schema declares', () => {
    expect(migrations.map((record) => record.version)).toEqual([schema.configVersion]);
    expect(migrations[0].lossy).toBe(false);
    expect(typeof migrations[0].changelog).toBe('string');
  });

  it('turns the empty revision-1 config into an empty steps list', () => {
    expect(migrations[0].migrate({})).toEqual({ steps: [] });
  });
});
