// MODULE-009: "A widget distribution MUST declare every specifier it expects the host to
// resolve on its behalf." Target: widget — but an INSTALLER is the only party positioned
// to check it, which is why the check lives here.
//
// THE FAILURE THIS CLOSES IS AN INSTALL-TIME QUESTION THAT USED TO GET A RENDER-TIME
// ANSWER. A host that supplies the substrate but not the Markdown parser produces a widget
// that fails to mount, correctly, with nothing at install time having said why. The
// administrator sees a broken widget in a browser; the fact they could have known at
// install was recorded as an accepted gap when the Markdown parser became host-provided.
import { describe, expect, it } from 'vitest';
import { checkExternals } from '../src/externals.js';

describe('checkExternals', () => {
  it('accepts a declaration every member of which the deployment supplies', () => {
    const result = checkExternals(['lit', '@webnubs/markdown'], ['lit', '@webnubs/markdown']);
    expect(result.ok).toBe(true);
    expect(result.unsupplied).toEqual([]);
  });

  it('accepts a deployment that supplies MORE than the widget declared', () => {
    const result = checkExternals(['lit'], ['lit', '@webnubs/markdown']);
    expect(result.ok).toBe(true);
  });

  it('names the specifier a deployment does not supply', () => {
    const result = checkExternals(['lit', '@webnubs/markdown'], ['lit']);
    expect(result.ok).toBe(false);
    expect(result.unsupplied).toEqual(['@webnubs/markdown']);
    expect(result.reason).toContain('@webnubs/markdown');
  });

  it('accepts a distribution that declares nothing and is self-contained', () => {
    expect(checkExternals([], ['lit']).ok).toBe(true);
    expect(checkExternals(undefined, ['lit']).ok).toBe(true);
  });

  it('refuses a declaration that is not an array of strings', () => {
    expect(checkExternals('lit', ['lit']).ok).toBe(false);
    expect(checkExternals([1], ['lit']).ok).toBe(false);
  });
});

describe('install with externals', () => {
  it('rejects an install whose widget declares a specifier the deployment lacks', async () => {
    const { install } = await import('../src/install.js');
    const { createHash } = await import('node:crypto');
    const bytes = new TextEncoder().encode('export const alpha = 1;\n');
    const integrity = `sha384-${createHash('sha384').update(bytes).digest('base64')}`;
    const committed = [];
    const result = await install(
      {
        modules: [
          {
            id: 'alpha',
            url: 'https://cdn/alpha.js',
            integrity,
            externals: ['lit', '@webnubs/markdown'],
          },
        ],
        supplied: ['lit'],
      },
      { readModule: async () => bytes, commit: async (m) => committed.push(m) },
    );
    expect(result.outcome).toBe('rejected');
    expect(committed).toEqual([]);
    expect(result.findings).toEqual([
      expect.objectContaining({ id: 'alpha', reason: 'unsupplied-external' }),
    ]);
  });
});
