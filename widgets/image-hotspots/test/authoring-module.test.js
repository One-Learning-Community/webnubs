// The built authoring module, as an installer and an editor meet it (MODULE-041, MODULE-042):
// one export, nothing registered, nothing imported, and named by the descriptor.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const descriptor = JSON.parse(readFileSync(resolve(HERE, '../grout.json'), 'utf8'));
const schema = readFileSync(resolve(HERE, '../form-schema.json'), 'utf8');
const BUILT = resolve(HERE, '..', descriptor.authoring.module);

describe('the authoring module', () => {
  it('is named by the descriptor, apart from the widget module', () => {
    expect(descriptor.authoring.module).toBe('dist/webnubs-widget-image-hotspots-authoring.js');
    expect(descriptor.authoring.module).not.toBe(descriptor.module);
    expect(descriptor.authoring.elements).toEqual(['webnubs-image-hotspots-placement']);
  });

  it('supplies every element the form schema names', () => {
    const named = [...schema.matchAll(/"element":\s*"([^"]+)"/g)].map((match) => match[1]);
    expect(named).toEqual(descriptor.authoring.elements);
  });

  it('was built', () => {
    expect(existsSync(BUILT), 'run the package build first').toBe(true);
  });

  const built = () => readFileSync(BUILT, 'utf8');

  it('has one export, customFields', () => {
    const exported = [...built().matchAll(/export\s*\{([^}]*)\}/g)].flatMap((match) =>
      match[1].split(',').map((part) =>
        part
          .trim()
          .split(/\s+as\s+/)
          .pop(),
      ),
    );
    expect(exported).toEqual(['customFields']);
    expect(built()).not.toMatch(/export\s+(default|const|class|function|\*)/);
  });

  it('keys customFields by the tag the descriptor lists', () => {
    expect(built()).toContain('webnubs-image-hotspots-placement');
  });

  it('registers nothing', () => {
    expect(built()).not.toMatch(/customElements\s*\.\s*define/);
  });

  it('imports nothing, statically or later', () => {
    expect(built()).not.toMatch(/^\s*import\s/m);
    expect(built()).not.toMatch(/\bimport\s*\(/);
    expect(built()).not.toMatch(/from\s*["']/);
  });

  it('is not loaded by the widget module', () => {
    const widget = readFileSync(resolve(HERE, '..', descriptor.module), 'utf8');
    expect(widget).not.toContain('PlacementField');
    expect(widget).not.toContain('webnubs:field-change');
  });
});
