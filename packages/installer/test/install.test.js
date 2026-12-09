// INTEGRITY-001 says "before that module is installed", and ORDERING IS THE REQUIREMENT.
// An installer that writes the bytes and then checks them has performed the ceremony of
// this design without the step the design exists for. `commit` is injected so that the
// ordering is observable: a test records when it was called relative to verification, and
// a rejected install must never have called it at all.
//
// INTEGRITY-002 adds the second half: reject AND report. A silent rejection is an outage
// with no explanation attached, so the report is asserted to name the module and the cause.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { install } from '../src/install.js';

const source = (id) => new TextEncoder().encode(`export const ${id} = 1;\n`);
const good = (id) => `sha384-${createHash('sha384').update(source(id)).digest('base64')}`;

function recordingIo(overrides = {}) {
  const calls = [];
  return {
    calls,
    io: {
      readModule: async (ref) => {
        calls.push(`read:${ref.id}`);
        return source(ref.id);
      },
      commit: async (modules) => {
        calls.push(`commit:${modules.map((m) => m.id).join(',')}`);
      },
      ...overrides,
    },
  };
}

describe('install', () => {
  it('installs when every module matches its manifest entry', async () => {
    const { io, calls } = recordingIo();
    const result = await install(
      { modules: [{ id: 'alpha', url: 'https://cdn/alpha.js', integrity: good('alpha') }] },
      io,
    );
    expect(result.outcome).toBe('installed');
    expect(calls).toEqual(['read:alpha', 'commit:alpha']);
  });

  it('verifies EVERY module before committing ANY of them', async () => {
    const { io, calls } = recordingIo();
    await install(
      {
        modules: [
          { id: 'alpha', url: 'https://cdn/alpha.js', integrity: good('alpha') },
          { id: 'beta', url: 'https://cdn/beta.js', integrity: good('beta') },
        ],
      },
      io,
    );
    expect(calls).toEqual(['read:alpha', 'read:beta', 'commit:alpha,beta']);
  });

  it('rejects a mismatch and NEVER commits', async () => {
    const { io, calls } = recordingIo();
    const result = await install(
      { modules: [{ id: 'alpha', url: 'https://cdn/alpha.js', integrity: 'sha384-d3Jvbmc=' }] },
      io,
    );
    expect(result.outcome).toBe('rejected');
    expect(calls.some((call) => call.startsWith('commit'))).toBe(false);
  });

  it('rejects the WHOLE install when one module of several fails', async () => {
    const { io, calls } = recordingIo();
    const result = await install(
      {
        modules: [
          { id: 'alpha', url: 'https://cdn/alpha.js', integrity: good('alpha') },
          { id: 'beta', url: 'https://cdn/beta.js', integrity: 'sha384-d3Jvbmc=' },
        ],
      },
      io,
    );
    expect(result.outcome).toBe('rejected');
    expect(calls.some((call) => call.startsWith('commit'))).toBe(false);
  });

  it('reports the mismatch to the administrator, naming the module and both digests', async () => {
    const { io } = recordingIo();
    const result = await install(
      { modules: [{ id: 'alpha', url: 'https://cdn/alpha.js', integrity: 'sha384-d3Jvbmc=' }] },
      io,
    );
    expect(result.report).toContain('alpha');
    expect(result.report).toContain('https://cdn/alpha.js');
    expect(result.report).toContain('d3Jvbmc=');
    expect(result.findings).toEqual([expect.objectContaining({ id: 'alpha', reason: 'mismatch' })]);
  });

  it('rejects rather than throwing when a module cannot be fetched', async () => {
    const { io } = recordingIo({
      readModule: async () => {
        throw new Error('502 from origin');
      },
    });
    const result = await install(
      { modules: [{ id: 'alpha', url: 'https://cdn/alpha.js', integrity: good('alpha') }] },
      io,
    );
    expect(result.outcome).toBe('rejected');
    expect(result.report).toContain('502 from origin');
  });

  it('rejects an empty manifest rather than reporting a successful install of nothing', async () => {
    const { io } = recordingIo();
    const result = await install({ modules: [] }, io);
    expect(result.outcome).toBe('rejected');
  });
});
