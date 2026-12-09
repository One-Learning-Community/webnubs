// The verdict rules, against planted records. The browser half lives in
// tests/host-tier.spec.js; these are the rules themselves, which are arithmetic over an
// observation list and are cheaper to get right against fabricated inputs.
import { describe, expect, it } from 'vitest';
import {
  CHANNEL_HOST_REQUIREMENTS,
  assertHostChannelContract,
} from '../src/host-tier/channel.js';

const byId = (results) => Object.fromEntries(results.map((r) => [r.requirementId, r]));

describe('assertHostChannelContract', () => {
  it('returns exactly the nine identifiers, in order', () => {
    const results = assertHostChannelContract({ done: true, observations: [] });
    expect(results.map((r) => r.requirementId)).toEqual([...CHANNEL_HOST_REQUIREMENTS]);
  });

  it('reports cantTell — not pass — when the page never reached the probe', () => {
    const results = assertHostChannelContract({ done: false, observations: [] });
    expect(results.every((r) => r.outcome === 'cantTell')).toBe(true);
  });

  it('reports cantTell for an observation the probe could not make', () => {
    const results = byId(
      assertHostChannelContract({
        done: true,
        observations: [{ id: 'CHANNEL-002', ok: null, detail: 'no host answered' }],
      }),
    );
    expect(results['CHANNEL-002'].outcome).toBe('cantTell');
    expect(results['CHANNEL-002'].detail).toContain('no host answered');
  });

  it('passes what the probe observed and fails what it contradicted, with the why', () => {
    const results = byId(
      assertHostChannelContract({
        done: true,
        observations: [
          { id: 'CHANNEL-002', ok: true, detail: 'both set synchronously' },
          { id: 'CHANNEL-017', ok: false, detail: 'announce -> true' },
        ],
      }),
    );
    expect(results['CHANNEL-002'].outcome).toBe('pass');
    expect(results['CHANNEL-017'].outcome).toBe('fail');
    expect(results['CHANNEL-017'].detail).toContain('undefined');
    expect(results['CHANNEL-017'].detail).toContain('announce -> true');
  });
});
