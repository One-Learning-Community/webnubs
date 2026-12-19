// Open a whole asset: run each entry's settings up its own widget's migration chain
// (MIGRATE-013/014), the same `openEntry` a single widget opens through. An entry whose widget
// did not load is left exactly as stored; the check then refuses it by name.

import { openEntry } from './open.js';

/**
 * The key a widget type is known by: its module URL, or a bare module string itself.
 *
 * @param {{module?: unknown}} entry
 * @returns {string}
 */
export function typeKey(entry) {
  const module = entry?.module;
  if (typeof module === 'string') return module;
  if (typeof module?.url === 'string') return module.url;
  return typeof module?.path === 'string' ? module.path : '';
}

/**
 * @param {{widgets: any[], metadata?: any}} content
 * @param {Map<string, {formSchema: {configVersion: number}, migrations: unknown[]} | {failed: string}>} bundles
 * @returns {Promise<{content: {widgets: any[], metadata?: any}, notUpgraded: Set<string>, applied: Map<string, ReadonlyArray<object>>}>}
 */
export async function openContent(content, bundles) {
  const notUpgraded = new Set();
  const applied = new Map();
  const widgets = content.widgets.map((entry) => {
    const bundle = bundles.get(typeKey(entry));
    if (bundle === undefined || 'failed' in bundle) return entry;
    const { config, warnings } = openEntry(entry, bundle);
    const steps = warnings.filter((warning) => warning?.kind === 'applied');
    if (warnings.some((warning) => warning?.kind !== 'applied')) {
      notUpgraded.add(entry.widgetId);
      return entry;
    }
    applied.set(entry.widgetId, steps);
    return { ...entry, config, configVersion: bundle.formSchema.configVersion };
  });
  return { content: { ...content, widgets }, notUpgraded, applied };
}
