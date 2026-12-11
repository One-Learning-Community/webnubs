// Build configuration for webnubs-true-false-solid: true-false's, plus Solid's JSX compiler.
// `vite-plugin-solid` compiles the JSX to `solid-js/web` calls; `solid-js` itself stays
// external (`@webnubs/build-config`'s `SOLID_EXTERNAL`), supplied once per page by the host.
import { createWidgetBuildConfig } from '@webnubs/build-config';
import solid from 'vite-plugin-solid';

export default createWidgetBuildConfig({
  entry: 'src/index.jsx',
  name: 'webnubs-widget-true-false-solid',
  root: import.meta.dirname,
  plugins: [solid()],
});
