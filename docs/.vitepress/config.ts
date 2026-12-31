import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitepress';

import { DOCUMENTED_WIDGETS } from '../lib/widgets.js';

const REPO = 'https://github.com/One-Learning-Community/webnubs';
const GALLERY = fileURLToPath(new URL('../../apps/gallery/dist', import.meta.url));

/**
 * In development, serve the built gallery where the published site has it, so the live examples
 * work. `site:assemble` does this job for the build.
 */
const galleryInDevelopment = {
  name: 'webnubs-gallery-in-development',
  configureServer(server) {
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
    server.middlewares.use('/webnubs/gallery', (request, response, next) => {
      const path = decodeURIComponent(new URL(request.url ?? '/', 'http://x').pathname);
      const file = join(GALLERY, path === '/' ? 'index.html' : path);
      if (!file.startsWith(GALLERY) || !existsSync(file) || !statSync(file).isFile()) {
        next();
        return;
      }
      const type = types[extname(file)];
      if (type !== undefined) response.setHeader('content-type', type);
      createReadStream(file).pipe(response);
    });
  },
};

const guide = [
  {
    text: 'Guide',
    items: [
      { text: 'Get started', link: '/guide/get-started' },
      { text: 'Not using Laravel?', link: '/guide/other-hosts' },
    ],
  },
];

const widgets = [
  {
    text: 'Widgets',
    items: [
      { text: 'All widgets', link: '/widgets/' },
      ...DOCUMENTED_WIDGETS.map(({ module, title }) => ({
        text: title,
        link: `/widgets/${module}`,
      })),
    ],
  },
];

export default defineConfig({
  title: 'WebNubs',
  description: 'Interactive learning widgets for your own app, built on the open Grout protocol.',
  base: '/webnubs/',
  cleanUrls: true,
  lastUpdated: true,
  // Everything in this folder that isn't a page of the site. `superpowers` is a private link
  // some checkouts have; `e2e/site.spec.js` checks that none of these reach the build.
  srcExclude: [
    'design/**',
    'superpowers/**',
    'walkthrough/**',
    'test/**',
    'e2e/**',
    'test-results/**',
  ],
  // The gallery is a separate build placed beneath this one, so VitePress can't see its pages.
  // `e2e/site.spec.js` follows those links instead.
  ignoreDeadLinks: [/^\/gallery\//],
  vite: { plugins: [galleryInDevelopment] },
  themeConfig: {
    search: { provider: 'local' },
    nav: [
      { text: 'Guide', link: '/guide/get-started', activeMatch: '/guide/' },
      { text: 'Widgets', link: '/widgets/', activeMatch: '/widgets/' },
      // `_self`: a page load, because the gallery isn't one of VitePress's own pages.
      { text: 'Gallery', link: '/gallery/', target: '_self' },
      { text: 'Reference', link: '/reference' },
    ],
    sidebar: { '/guide/': guide, '/reference': guide, '/widgets/': widgets },
    socialLinks: [{ icon: 'github', link: REPO }],
    outline: [2, 3],
  },
});
