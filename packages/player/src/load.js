// Which modules a page needs, and loading them. The importer is injected: boot.js passes a real
// dynamic import (resolved through the page's import map, integrity included) and a test passes a
// recording fake.
//
// TWO DEPENDENCY GROUPS, LOADED AND FAILED SEPARATELY. Inline placements need the viewer and the
// adapter; frame placements need the embedder. A failed group becomes a function that throws that
// group's error, so mountPlacements reports it in each dependent placement's own status line and
// the other group's placements still mount. A group nobody needs is never imported: a frame-only
// page's import map has no `@webnubs/viewer`.

/**
 * @param {Array<{ok: boolean, block?: any}>} reads results of readBlock, one per placement
 * @param {(specifier: string) => Promise<any>} importer
 * @returns {Promise<Record<string, any>>} the dependencies for mountPlacements
 */
export async function loadDependencies(reads, importer) {
  const needs = (mode) => reads.some((read) => read.ok && read.block.mode === mode);
  const deps = {};

  if (needs('inline')) {
    try {
      const [{ createViewer }, { createGroutHostAdapter, createOperatorLogger }] = await Promise.all([
        importer('@webnubs/viewer'),
        importer('@webnubs/player/adapter'),
      ]);
      Object.assign(deps, { createViewer, createAdapter: createGroutHostAdapter, createOperatorLogger });
    } catch (error) {
      const failed = () => {
        throw error;
      };
      Object.assign(deps, { createViewer: failed, createAdapter: failed, createOperatorLogger: failed });
    }
  }

  if (needs('frame')) {
    try {
      deps.mountFrame = (await importer('@webnubs/player/embed')).mountGroutFrame;
    } catch (error) {
      deps.mountFrame = () => {
        throw error;
      };
    }
  }
  return deps;
}
