// The descriptor is the tier's entire interface to a host it did not write. A field
// that is wrong here produces a refusal an integrator cannot act on, which is the
// failure mode this file exists to prevent: every refusal below is asserted to name
// the field and say what was expected.
import { describe, expect, it } from 'vitest';
import { DESCRIPTOR_VERSION, loadDescriptor } from '../src/host-tier/descriptor.js';

const valid = JSON.stringify({
  descriptorVersion: 1,
  name: 'Example PHP host',
  pageUrl: 'http://localhost:8080/grout/conformance?case={case}',
  install: { command: ['php', 'artisan', 'webnubs:install'] },
});

describe('loadDescriptor', () => {
  it('accepts a descriptor naming a page and one adapter command', () => {
    const loaded = loadDescriptor(valid, { path: '/tmp/grout-host.json' });
    expect(loaded.ok).toBe(true);
    expect(loaded.descriptor.name).toBe('Example PHP host');
    expect(loaded.descriptor.install.command).toEqual(['php', 'artisan', 'webnubs:install']);
    expect(loaded.descriptor.validateEnvelope).toBeNull();
  });

  it('refuses a descriptor whose version it does not implement, naming both versions', () => {
    const text = JSON.stringify({ descriptorVersion: 99, name: 'x', pageUrl: 'http://x/{case}' });
    const loaded = loadDescriptor(text, { path: '/tmp/grout-host.json' });
    expect(loaded.ok).toBe(false);
    expect(loaded.reason).toContain('99');
    expect(loaded.reason).toContain(String(DESCRIPTOR_VERSION));
  });

  // -- THE WIDENED SURFACE, AND WHY IT NEEDED NO VERSION BUMP --
  //
  // `migrate`, `authoring` and `render` were added ADDITIVELY at contract version 1. The
  // property that makes that safe is asserted here rather than argued: a descriptor written
  // before those commands existed still loads, and is graded on exactly what it declares.
  it('parses all six commands when a descriptor declares them', () => {
    const text = JSON.stringify({
      descriptorVersion: 1,
      name: 'Six-command host',
      pageUrl: 'http://x/{case}',
      install: { command: ['a'] },
      validateEnvelope: { command: ['b'] },
      operatorLog: { command: ['c'] },
      migrate: { command: ['d'] },
      authoring: { command: ['e'] },
      render: { command: ['f'] },
    });
    const loaded = loadDescriptor(text, { path: '/tmp/grout-host.json' });
    expect(loaded.ok).toBe(true);
    for (const field of [
      'install',
      'validateEnvelope',
      'operatorLog',
      'migrate',
      'authoring',
      'render',
    ]) {
      expect(loaded.descriptor[field], field).toEqual({
        command: [expect.any(String)],
        cwd: null,
        timeoutMs: 30_000,
      });
    }
  });

  it('loads a PRE-TRANCHE descriptor unchanged, defaulting every new command to null', () => {
    // The exact shape a host wrote before this tranche existed. It must keep working: that
    // is the whole justification for adding the commands without bumping the version.
    const loaded = loadDescriptor(valid, { path: '/tmp/grout-host.json' });
    expect(loaded.ok).toBe(true);
    expect(loaded.descriptor.migrate).toBeNull();
    expect(loaded.descriptor.authoring).toBeNull();
    expect(loaded.descriptor.render).toBeNull();
  });

  it('still refuses a command member that is not a string, on a NEW command too', () => {
    const text = JSON.stringify({
      descriptorVersion: 1,
      name: 'x',
      pageUrl: 'http://x/{case}',
      migrate: { command: ['node', 7] },
    });
    const loaded = loadDescriptor(text, { path: '/tmp/grout-host.json' });
    expect(loaded.ok).toBe(false);
    expect(loaded.reason).toContain('migrate.command');
  });

  it('refuses a pageUrl with no {case} placeholder, because every case would load one page', () => {
    const text = JSON.stringify({ descriptorVersion: 1, name: 'x', pageUrl: 'http://x/fixed' });
    const loaded = loadDescriptor(text, { path: '/tmp/grout-host.json' });
    expect(loaded.ok).toBe(false);
    expect(loaded.reason).toContain('{case}');
  });

  it('refuses an empty command array rather than spawning nothing', () => {
    const text = JSON.stringify({
      descriptorVersion: 1,
      name: 'x',
      pageUrl: 'http://x/{case}',
      install: { command: [] },
    });
    const loaded = loadDescriptor(text, { path: '/tmp/grout-host.json' });
    expect(loaded.ok).toBe(false);
    expect(loaded.reason).toContain('install');
  });

  it('reports a JSON syntax error against the file path the operator typed', () => {
    const loaded = loadDescriptor('{not json', { path: '/tmp/grout-host.json' });
    expect(loaded.ok).toBe(false);
    expect(loaded.reason).toContain('/tmp/grout-host.json');
  });

  it('defaults a command timeout rather than waiting forever', () => {
    const loaded = loadDescriptor(valid, { path: '/tmp/grout-host.json' });
    expect(loaded.descriptor.install.timeoutMs).toBeGreaterThan(0);
  });
});
