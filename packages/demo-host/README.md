# `@webnubs/demo-host` (private)

The install step this repository's demonstration pages share. `apps/viewer-harness` and
`apps/gallery` both run it before they are served:

1. `installHostRuntime(outDir)` copies the prebuilt runtime the page supplies to every widget
   (`@webnubs/host-runtime`'s `dist/`: `lit`, `@webnubs/widget-base`, `@webnubs/markdown` and their
   subpaths, one file per specifier) into one vendor directory, and returns its `runtime.json`.
2. `installWidget(source, publicRoot)` copies a built widget module in and digests the bytes it
   wrote. A missing build is refused, naming the command that makes it.
3. `writeInstallRecord(...)` writes the record of what was installed, keyed by digest. That is the
   manifest the page hands its viewer.
4. `importMapFor()` is the import map a page carries for step 1's files. Each page's tests assert
   its `index.html` carries exactly this map.

It is private and not published: it prepares this repository's own pages and is not a deployment
tool. A real host verifies third-party runtime modules at install time on its server; see
`spec/protocol/03-module-topology.md`.
