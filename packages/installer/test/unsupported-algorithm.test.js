// INTEGRITY-003, and the reason it is not a special case of INTEGRITY-002.
//
// A digest that does not match is a host that CHECKED and found the bytes wrong. An
// algorithm the host does not implement is a host that CANNOT CHECK. The tempting
// implementation — skip what you cannot compute, install the rest — reports success while
// installing unverified bytes, and it does so for exactly the modules whose provenance is
// least understood. That is tier 3 wearing tier 1's report, which is the thing §8 of
// 03-module-topology.md exists to make impossible to describe.
//
// The last test is the one that matters most: a manifest mixing a supported algorithm with
// an unsupported one must reject the WHOLE install, not install the half it could verify.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { install } from '../src/install.js';
import { SUPPORTED_ALGORITHMS } from '../src/integrity.js';

const source = (id) => new TextEncoder().encode(`export const ${id} = 1;\n`);
const good = (id) => `sha384-${createHash('sha384').update(source(id)).digest('base64')}`;

function recordingIo() {
  const calls = [];
  return {
    calls,
    io: {
      readModule: async (ref) => source(ref.id),
      commit: async (modules) => calls.push(`commit:${modules.map((m) => m.id).join(',')}`),
    },
  };
}

describe('an algorithm the host does not implement', () => {
  it('rejects rather than proceeding unverified', async () => {
    const { io, calls } = recordingIo();
    const result = await install(
      { modules: [{ id: 'alpha', url: 'https://cdn/alpha.js', integrity: 'md5-YWJjZA==' }] },
      io,
    );
    expect(result.outcome).toBe('rejected');
    expect(calls).toEqual([]);
  });

  it('reports the cause as the algorithm, not as a mismatch', async () => {
    const { io } = recordingIo();
    const result = await install(
      { modules: [{ id: 'alpha', url: 'https://cdn/alpha.js', integrity: 'md5-YWJjZA==' }] },
      io,
    );
    expect(result.findings).toEqual([
      expect.objectContaining({ id: 'alpha', reason: 'unsupported-algorithm' }),
    ]);
    expect(result.report).toContain('md5');
    expect(result.report).not.toContain('do not match the manifest');
  });

  it('tells the administrator which algorithms this host does implement', async () => {
    const { io } = recordingIo();
    const result = await install(
      { modules: [{ id: 'alpha', url: 'https://cdn/alpha.js', integrity: 'md5-YWJjZA==' }] },
      io,
    );
    for (const algorithm of SUPPORTED_ALGORITHMS) {
      expect(result.report).toContain(algorithm);
    }
  });

  it('rejects the whole install rather than installing the modules it COULD verify', async () => {
    const { io, calls } = recordingIo();
    const result = await install(
      {
        modules: [
          { id: 'alpha', url: 'https://cdn/alpha.js', integrity: good('alpha') },
          { id: 'beta', url: 'https://cdn/beta.js', integrity: 'md5-YWJjZA==' },
        ],
      },
      io,
    );
    expect(result.outcome).toBe('rejected');
    expect(calls).toEqual([]);
    expect(result.findings).toHaveLength(1);
  });
});
