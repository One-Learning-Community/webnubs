// Asking a widget about a config before publishing (LIFECYCLE-031): the loader resolves each
// entry's module exactly as a mount does, and the caller treats a failed answer as a refusal.
import { describe, expect, it } from 'vitest';
import { checkConfigWith, loadWidgetClasses } from '../src/check.js';

const DIGEST = 'sha256-' + 'a'.repeat(64);
const ORIGINS = { cdn: 'https://cdn.example/' };
const MANIFEST = { [DIGEST]: { title: 'Widget', configVersion: 1 } };

const entry = (widgetId, module) => ({ widgetId, module, config: {}, configVersion: 1 });

class Accepting {
  static checkConfig() {
    return [];
  }
}

/** Seams standing in for the registration cache and the element registry. */
function seams() {
  const resolved = [];
  return {
    resolved,
    resolveModule: async (pinnedUrl, digest) => {
      resolved.push({ pinnedUrl, digest });
      return 'webnubs-widget-abc';
    },
    getClass: (tag) => (tag === 'webnubs-widget-abc' ? Accepting : undefined),
  };
}

describe('checkConfigWith', () => {
  it('passes a well-formed answer through as a copy', () => {
    const answer = [{ pointer: '/passage', message: 'Use double braces.' }];
    class Widget {
      static checkConfig() {
        return answer;
      }
    }
    const problems = checkConfigWith(Widget, {}, { locale: 'en' });
    expect(problems).toEqual(answer);
    expect(problems).not.toBe(answer);
  });

  it('asks with the config and the options', () => {
    const asked = [];
    class Widget {
      static checkConfig(config, options) {
        asked.push([config, options]);
        return [];
      }
    }
    checkConfigWith(Widget, { a: 1 }, { locale: 'fr' });
    expect(asked).toEqual([[{ a: 1 }, { locale: 'fr' }]]);
  });

  it('accepts a widget that declares no checkConfig', () => {
    expect(checkConfigWith(class {}, {}, {})).toEqual([]);
  });

  it('treats a throw as a refusal', () => {
    class Widget {
      static checkConfig() {
        throw new Error('boom');
      }
    }
    expect(checkConfigWith(Widget, {}, {})).toEqual([
      { pointer: '', message: expect.stringContaining('boom') },
    ]);
  });

  it('treats a malformed answer as a refusal', () => {
    for (const answer of [
      {},
      null,
      [null],
      [{ pointer: 1, message: 'x' }],
      [{ pointer: '', message: '' }],
      Promise.resolve([]),
    ]) {
      class Widget {
        static checkConfig() {
          return answer;
        }
      }
      expect(checkConfigWith(Widget, {}, {})).toEqual([
        { pointer: '', message: expect.stringMatching(/could not check/) },
      ]);
    }
  });

  it('treats an answer that throws while it is read as a refusal, never a throw', () => {
    const hostile = () => {
      throw new Error('hostile');
    };
    for (const answer of [
      new Proxy([], { get: (t, k) => (k === 'length' ? hostile() : Reflect.get(t, k)) }),
      [Object.defineProperty({ message: 'x' }, 'pointer', { get: hostile, enumerable: true })],
      [Object.defineProperty({ pointer: '' }, 'message', { get: hostile, enumerable: true })],
    ]) {
      class Widget {
        static checkConfig() {
          return answer;
        }
      }
      expect(checkConfigWith(Widget, {}, {})).toEqual([
        { pointer: '', message: expect.stringContaining('hostile') },
      ]);
    }
  });
});

describe('loadWidgetClasses', () => {
  it('resolves an origin reference and returns the class', async () => {
    const s = seams();
    const loaded = await loadWidgetClasses({
      origins: ORIGINS,
      manifest: MANIFEST,
      content: { widgets: [entry('w1', { origin: 'cdn', path: 'w/a.js', integrity: DIGEST })] },
      ...s,
    });
    expect(loaded.get('w1')).toEqual({ ok: true, WidgetClass: Accepting });
    expect(s.resolved).toEqual([{ pinnedUrl: 'https://cdn.example/w/a.js', digest: DIGEST }]);
  });

  it('accepts a pinned URL on a configured origin', async () => {
    const s = seams();
    const loaded = await loadWidgetClasses({
      origins: ORIGINS,
      manifest: MANIFEST,
      content: { widgets: [entry('w1', { url: 'https://cdn.example/w/a.js', integrity: DIGEST })] },
      ...s,
    });
    expect(loaded.get('w1')?.ok).toBe(true);
  });

  it('refuses a module the install record does not carry', async () => {
    const s = seams();
    const other = 'sha256-' + 'b'.repeat(64);
    const loaded = await loadWidgetClasses({
      origins: ORIGINS,
      manifest: MANIFEST,
      content: { widgets: [entry('w1', { origin: 'cdn', path: 'w/a.js', integrity: other })] },
      ...s,
    });
    expect(loaded.get('w1')).toEqual({ ok: false, message: expect.stringContaining('install') });
    expect(s.resolved).toEqual([]);
  });

  it('refuses a URL on an origin nobody configured', async () => {
    const s = seams();
    const loaded = await loadWidgetClasses({
      origins: ORIGINS,
      manifest: MANIFEST,
      content: { widgets: [entry('w1', { url: 'https://evil.example/a.js', integrity: DIGEST })] },
      ...s,
    });
    expect(loaded.get('w1')?.ok).toBe(false);
    expect(s.resolved).toEqual([]);
  });

  it('reports a module that fails to load, per entry, without failing the others', async () => {
    const s = seams();
    const loaded = await loadWidgetClasses({
      origins: ORIGINS,
      manifest: MANIFEST,
      content: {
        widgets: [
          entry('bad', { origin: 'cdn', path: 'w/bad.js', integrity: DIGEST }),
          entry('good', { origin: 'cdn', path: 'w/a.js', integrity: DIGEST }),
        ],
      },
      ...s,
      resolveModule: async (pinnedUrl) => {
        if (pinnedUrl.endsWith('bad.js')) throw new Error('404');
        return 'webnubs-widget-abc';
      },
    });
    expect(loaded.get('bad')).toEqual({ ok: false, message: expect.stringContaining('404') });
    expect(loaded.get('good')?.ok).toBe(true);
  });
});
