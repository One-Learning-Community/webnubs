// No live region anywhere in the widget's own tree (A11Y-005): an open is announced through the
// host's `announce` service. A source scan, paired with the rendered-tree assertion in
// `test/browser/announcement.test.js`. `widgets/rating/test/no-live-region.test.js` carries the
// long form of why both exist.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { stripComments } from './strip-comments.js';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../src');
const RENDERING_SOURCES = ['geometry.js', 'index.js', 'state.js', 'styles.css'];
const LIVE_ROLES = Object.freeze(['alert', 'status', 'log', 'marquee', 'timer', 'alertdialog']);

function liveRegionForms(code) {
  const found = [];
  for (const attribute of ['aria-live', 'aria-atomic', 'aria-relevant', 'aria-busy']) {
    if (code.includes(attribute)) found.push(attribute);
  }
  for (const role of LIVE_ROLES) {
    const quoted = new RegExp(`role\\s*=\\s*["'\`]${role}["'\`]`);
    const bound = new RegExp(`role=\\$\\{[^}]*["'\`]${role}["'\`]`);
    const assigned = new RegExp(`["'\`]role["'\`]\\s*,\\s*["'\`]${role}["'\`]`);
    if (quoted.test(code) || bound.test(code) || assigned.test(code)) found.push(`role=${role}`);
  }
  return found;
}

const read = (name) => stripComments(readFileSync(join(SRC, name), 'utf8'));

describe('no live region in the widget (A11Y-005)', () => {
  for (const name of RENDERING_SOURCES) {
    it(`carries none in ${name}`, () => {
      expect(liveRegionForms(read(name))).toEqual([]);
    });
  }

  it('scans every module in src/, so the list cannot go stale unnoticed', () => {
    const present = readdirSync(SRC).filter((name) => /\.(js|css)$/.test(name));
    expect(present.sort()).toEqual(RENDERING_SOURCES);
  });

  it('scanned real code', () => {
    expect(read('index.js')).toContain('export class WidgetClass');
  });

  it('announces through the granted service instead', () => {
    expect(read('index.js')).toContain('this.announce(');
    expect(read('index.js')).toContain("'announce'");
  });
});

describe('the scan finds a live region when there is one', () => {
  it('catches the attributes', () => {
    expect(liveRegionForms('html`<p aria-live="polite" aria-atomic="true">`')).toEqual([
      'aria-live',
      'aria-atomic',
    ]);
  });

  it('catches every implicitly live role, written, bound or assigned', () => {
    for (const role of LIVE_ROLES) {
      expect(liveRegionForms(`html\`<div role="${role}">\``)).toEqual([`role=${role}`]);
    }
    expect(liveRegionForms("html`<div role=${flag ? 'alert' : 'none'}>`")).toEqual(['role=alert']);
    expect(liveRegionForms('node.setAttribute("role", "status");')).toEqual(['role=status']);
  });

  it('catches one added to the real element source', () => {
    const damaged = read('index.js').replace('role="group"', 'role="status"');
    expect(damaged).not.toBe(read('index.js'));
    expect(liveRegionForms(damaged)).toEqual(['role=status']);
  });
});
