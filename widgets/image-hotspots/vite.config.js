// The widget module's build: an entry, a name and a location, and nothing else, so the
// determinism gate tests `@webnubs/build-config` and not settings written here. The editor
// control is built by `vite.config.authoring.js` beside this file.
import { createWidgetBuildConfig } from '@webnubs/build-config';

export default createWidgetBuildConfig({
  entry: 'src/index.js',
  name: 'webnubs-widget-image-hotspots',
  root: import.meta.dirname,
});
