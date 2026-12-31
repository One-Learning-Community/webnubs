import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { exampleContent } from '../lib/content.js';
import { DOCUMENTED_WIDGETS } from '../lib/widgets.js';

const versionOf = (widget) =>
  JSON.parse(
    readFileSync(new URL(`../../widgets/${widget}/form-schema.json`, import.meta.url), 'utf8'),
  ).configVersion;

describe('the content shown on a widget page', () => {
  it.each(DOCUMENTED_WIDGETS.map((entry) => [entry.module, entry]))(
    '%s: is whole, each entry at its own widget’s version',
    (module, entry) => {
      const { widgets, metadata } = exampleContent(entry, versionOf);
      const ids = widgets.map((widget) => widget.widgetId);
      expect(new Set(ids).size).toBe(ids.length);
      for (const { slots = [] } of widgets) {
        for (const slot of slots) expect(ids).toContain(slot.childWidgetId);
      }
      expect(widgets[0].configVersion).toBe(versionOf(module));
      const sources = (metadata?.assets ?? []).map((asset) => asset.source);
      for (const [, address] of JSON.stringify(widgets).matchAll(/"src":"([^"]+)"/g)) {
        expect(sources).toContain(address);
      }
    },
  );

  it('gives a container’s children, at their own versions', () => {
    const container = DOCUMENTED_WIDGETS.find((entry) => entry.module === 'container');
    const { widgets } = exampleContent(container, versionOf);
    expect(widgets.map((widget) => widget.widgetId)).toEqual([
      'container',
      'step-lookup',
      'step-connection',
      'step-confidence',
    ]);
    expect(widgets[2].configVersion).toBe(versionOf('true-false'));
  });
});
