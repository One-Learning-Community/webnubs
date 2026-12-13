// The learner page's boot, for every placement on it. The server has already resolved origins,
// manifest, content and the persistence endpoints into each placement's inert JSON block
// (see mount.js for the shape); this hands them to the viewer, one placement at a time.
//
// Everything arrives as inert JSON in non-executable <script type="application/json"> blocks, read
// with textContent, including the bearer token the adapter sends on every request and the CSRF
// token this page spends only on refreshing it. Nothing here evals, and nothing constructs a
// module from page data.
//
// Every import is a BARE specifier, resolved by the page's nonced import map. The map is the one
// place a URL is chosen, and it carries the build's digest and each file's integrity. A specifier
// resolved against this file's own URL would silently drop both.
//
// IMPORTED THROUGH load.js, WHICH HOLDS THE TRY, NOT AT THE TOP. A static import that fails (a fetch error, or a byte
// that does not match the import map's integrity) fails the whole module before any of it runs,
// so nothing would ever report it and every placement would sit at "booting…". A dynamic import of
// the same bare specifier is resolved through the same map, integrity included, and its failure
// lands in each placement's own status line.
//
// THE VIEWER IS IMPORTED ONLY WHEN SOME PLACEMENT NEEDS IT. A frame-mode page's import map holds
// the player's own entries and no `@webnubs/viewer`, because its content runs in the frame.
import { loadDependencies } from './load.js';
import { createSharedLiveRegion } from './live-region.js';
import { mountPlacements, readBlock } from './mount.js';

const reads = [...document.querySelectorAll('[data-grout-placement]')].map(readBlock);
const deps = await loadDependencies(reads, (specifier) => import(specifier));

const results = await mountPlacements({ document, region: createSharedLiveRegion(document), ...deps });
for (const result of results) if (!result.ok) console.error('[grout-host]', result.error);
