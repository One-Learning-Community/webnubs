# @webnubs/host-runtime

The code a page supplies once to every Grout widget it loads, prebuilt, plus the reference
viewer. A widget imports `lit`, `@webnubs/widget-base`, `@webnubs/markdown` and the rest by bare
specifier and carries none of them, so the host has to supply exactly one copy of each through
an import map (spec, `03-module-topology.md`). This package is that copy, built in one pass so
code two modules share exists once.

Nothing here needs building by a host. Copy `dist/` somewhere your pages can fetch it, and read
`dist/runtime.json` to write the import map. That works the same from PHP, Python or anything
else that can read JSON.

## What `dist/runtime.json` holds

| Key | What it is |
| --- | --- |
| `imports` | Each bare specifier a widget may import, and the file in `dist/` it maps to. |
| `viewer` | The viewer's file. A page loads it by URL, or maps it as `@webnubs/viewer`. |
| `files` | Every `.js` file in `dist/`, shared chunks included, with its `sha384-` integrity. Give every one of them an `integrity` entry in your import map: a chunk with no entry loads unchecked. |
| `substrates` | The Lit and Solid versions supplied, as the `range`, `lowest` and `highest` the spec asks a host to declare. |
| `optional` | Modules a host maps only if it wants them. Today that is `math`, which is large. |
| `build` | One digest over every file in `dist/` (sha256 over each file as `path NUL length NUL bytes`, sorted by path, first 16 hex characters). Publish the set under a path containing it, so its URLs never change meaning. |

From JavaScript, `importMapFrom(manifest, baseUrl, {optional, integrity})` builds the map for
you, and `substrateClaims(manifest)` lists the substrate versions.

## What it is not

It does not install widgets or check content. Those are a host's install step and its
validation; see `@webnubs/installer` and the spec.
