// openContent: each entry's settings run up its own widget's migration chain.
import { describe, expect, it } from 'vitest';
import { openContent } from '../src/open/content.js';

const REF = { url: 'https://cdn.test/stepper.js', integrity: 'sha256-x' };
const bundle = {
  formSchema: { configVersion: 2 },
  migrations: [{ version: 2, changelog: 'steps', lossy: false, migrate: () => ({ steps: [] }) }],
};

describe('openContent', () => {
  it('upgrades every entry and reports which it could not', async () => {
    const content = {
      widgets: [
        { widgetId: 'a', module: REF, configVersion: 1, config: {} },
        { widgetId: 'b', module: { url: 'https://cdn.test/gone.js', integrity: 'x' }, configVersion: 1, config: {} },
      ],
    };
    const opened = await openContent(content, new Map([[REF.url, bundle]]));
    expect(opened.content.widgets[0]).toMatchObject({ configVersion: 2, config: { steps: [] } });
    expect(opened.content.widgets[1]).toEqual(content.widgets[1]);
    expect(opened.notUpgraded).toEqual(new Set());
    expect(opened.applied.get('a')).toHaveLength(1);
    expect(content.widgets[0].configVersion).toBe(1);
  });

  it('marks an entry whose chain cannot reach the installed version', async () => {
    const broken = { ...bundle, migrations: [] };
    const opened = await openContent({ widgets: [{ widgetId: 'a', module: REF, configVersion: 1, config: {} }] }, new Map([[REF.url, broken]]));
    expect(opened.notUpgraded).toEqual(new Set(['a']));
  });
});
