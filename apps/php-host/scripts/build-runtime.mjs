// Invoked by `php artisan grout:runtime`, after it has copied @webnubs/host-runtime's prebuilt
// dist/ into GROUT_OUT and checked every file against its runtime.json. The runtime itself is
// never built here. This adds the one file grout-host puts beside it, grout-embed.js, the wrapper a
// framed page's outer document loads (scripts/build-embed.mjs), so it is content-addressed with
// everything else.

const WORKSPACE = process.env.GROUT_WORKSPACE;
const OUT = process.env.GROUT_OUT;

if (!WORKSPACE || !OUT) {
  console.error('build-runtime: run this through `php artisan grout:runtime`.');
  process.exit(1);
}

const { buildEmbed } = await import(new URL('./build-embed.mjs', import.meta.url).href);
await buildEmbed({ workspace: WORKSPACE, outDir: OUT });

console.log('runtime: wrote grout-embed.js');
