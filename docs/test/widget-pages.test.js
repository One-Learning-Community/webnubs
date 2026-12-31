// Every widget we publish has a page, and every page has its parts.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { CATALOG } from '../../apps/gallery/src/catalog.js';
import { DOCUMENTED_WIDGETS } from '../lib/widgets.js';

const ROOT = new URL('../../', import.meta.url);
const text = (path) => readFileSync(new URL(path, ROOT), 'utf8');

// The Solid build is the same widget written with another framework, so it has no page.
const PUBLISHED = readdirSync(new URL('widgets/', ROOT)).filter(
  (name) =>
    name !== 'true-false-solid' &&
    existsSync(new URL(`widgets/${name}/package.json`, ROOT)) &&
    JSON.parse(text(`widgets/${name}/package.json`)).private !== true,
);

describe('the widget pages', () => {
  it('are in the menu, one for each published widget', () => {
    expect(PUBLISHED).toHaveLength(12);
    expect(DOCUMENTED_WIDGETS.map((widget) => widget.module).sort()).toEqual(PUBLISHED.sort());
    expect(CATALOG.length).toBe(DOCUMENTED_WIDGETS.length + 1);
  });

  it.each(PUBLISHED)('%s has its example, settings, content and install command', (name) => {
    const page = text(`docs/widgets/${name}.md`);
    expect(page).toContain(`<WidgetExample module="${name}" />`);
    expect(page).toContain(`<WidgetSettings module="${name}" />`);
    expect(page).toContain(`<WidgetContent module="${name}" />`);
    expect(page).toContain(`php artisan webnubs:install --package=@webnubs/widget-${name}\n`);
    expect(text('docs/widgets/index.md')).toContain(`(/widgets/${name})`);
  });
});
