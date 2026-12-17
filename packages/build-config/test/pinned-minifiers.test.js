// The minifiers and targets are named in the factory rather than inherited, because a moved default
// moves every published hash. This pins that the factory emits them.

import { describe, expect, it } from 'vitest';
import {
  BUILD_TARGET,
  CSS_MINIFIER,
  CSS_TARGET,
  createWidgetBuildConfig,
  MINIFIER,
} from '../index.js';

const config = createWidgetBuildConfig({
  entry: 'index.js',
  name: 'probe',
  root: '/tmp/webnubs-probe',
});

describe('the build pins its minifiers and targets', () => {
  it('names the JS minifier', () => {
    expect(config.build.minify).toBe(MINIFIER);
  });

  it('asks the bundler for full minification, which Vite leaves off for library ES output', () => {
    expect(config.build.rollupOptions.output.minify).toBe(true);
  });

  it('names the CSS minifier and the CSS target', () => {
    expect(CSS_MINIFIER).toBe('lightningcss');
    expect(config.build.cssMinify).toBe(CSS_MINIFIER);
    expect(config.build.cssTarget).toBe(CSS_TARGET);
    expect(CSS_TARGET).toBe(BUILD_TARGET);
  });
});
