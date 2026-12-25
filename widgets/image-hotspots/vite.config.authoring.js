// The authoring module's build: the editor's placement control, as a second file beside the
// widget module. `selfContained`, because an authoring module may import nothing a host provides
// (MODULE-042) and so nothing is externalised. No element manifest: that describes the widget.
// `emptyOutDir: false`, because this runs after `vite.config.js` and must not delete its output.
import { createWidgetBuildConfig } from '@webnubs/build-config';

export default createWidgetBuildConfig({
  entry: 'src/authoring/index.js',
  name: 'webnubs-widget-image-hotspots-authoring',
  root: import.meta.dirname,
  selfContained: true,
  customElements: false,
  overrides: { emptyOutDir: false },
});
