// Build configuration for webnubs-fill-blanks: an entry, a name and a location, and nothing else, so
// `gate:determinism` tests `@webnubs/build-config` rather than a setting written down here.
// The kit stores this file as `vite.config.js.tmpl`, so the gate never builds the template
// itself; the generator renames it (see `widgets/mcq/vite.config.js` for the full reasoning).
import { createWidgetBuildConfig } from '@webnubs/build-config';

export default createWidgetBuildConfig({
  entry: 'src/index.js',
  name: 'webnubs-widget-fill-blanks',
  root: import.meta.dirname,
});
