// Where one run of the workbench keeps its built runtime and widget builds. Each widget folder
// gets its own, so a second workbench (on another widget, or a copy of this one) never clears
// the first one's builds.
import { createHash } from 'node:crypto';
import { join } from 'node:path';

/**
 * @param {string} appRoot The workbench app's folder.
 * @param {string} packageName The widget's package name, from its package.json.
 * @param {string} widgetRoot The widget folder's absolute path.
 * @returns {string}
 */
export function publicRootFor(appRoot, packageName, widgetRoot) {
  const name =
    String(packageName)
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase() || 'widget';
  const digest = createHash('sha256').update(widgetRoot).digest('hex').slice(0, 8);
  return join(appRoot, 'node_modules', '.workbench', `${name}-${digest}`, 'public');
}
