// A throwaway copy of a repo widget, for tests that write to a widget folder. Its
// `node_modules` is a link to the original's, so the copy can build.
import { cpSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WIDGETS = fileURLToPath(new URL('../../../../widgets/', import.meta.url));

/**
 * @param {string} name A folder under `widgets/`.
 * @returns {{dir: string, remove: () => void}}
 */
export function copyWidget(name) {
  const source = join(WIDGETS, name);
  const dir = join(mkdtempSync(join(tmpdir(), 'workbench-')), name);
  cpSync(source, dir, {
    recursive: true,
    filter: (path) =>
      !/\/(node_modules|dist|test-results|\.vitest-attachments)(\/|$)/.test(
        path.slice(source.length),
      ),
  });
  symlinkSync(join(source, 'node_modules'), join(dir, 'node_modules'), 'dir');
  return { dir, remove: () => rmSync(join(dir, '..'), { recursive: true, force: true }) };
}
