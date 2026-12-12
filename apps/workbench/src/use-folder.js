// The one folder store the page shares, connected to the server: loaded once, and updated by
// the server's pushes when a file changes on disk, a build is installed or a build fails.

import { createFolder, httpTransport } from './folder-store.js';

let folder;

/** @returns {ReturnType<typeof createFolder>} */
export function useFolder() {
  if (folder !== undefined) return folder;
  folder = createFolder({ transport: httpTransport });
  folder.load();
  if (import.meta.hot) {
    import.meta.hot.on('workbench:folder', (snapshot) => folder.apply(snapshot));
    import.meta.hot.on('workbench:module', (module) => {
      folder.state.module = module;
      folder.state.buildError = null;
    });
    import.meta.hot.on('workbench:build-error', (text) => {
      folder.state.buildError = text;
    });
  }
  return folder;
}
