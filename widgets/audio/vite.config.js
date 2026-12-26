// The widget module's build: an entry, a name and a location, and nothing else, so the
// determinism gate tests `@webnubs/build-config` and not settings written here.
import { createWidgetBuildConfig } from '@webnubs/build-config';

export default createWidgetBuildConfig({
  entry: 'src/index.js',
  name: 'webnubs-widget-audio',
  root: import.meta.dirname,
});
