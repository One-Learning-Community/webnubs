# A Grout host in Laravel — head start

A Laravel 13 app that installs widget modules with install-time verification and serves them
through the WebNubs viewer. Verified end to end on 2026-09-22: one MCQ rendered, Markdown
parsed, `mounted 1 of 1`.

**This is scaffolding, not a reference.** It was written with Claude, as scaffolding for
exercising the protocol from a server-rendered host, and it is deliberately not a model of how a
host should integrate Grout. It is committed at `apps/php-host` but is not a pnpm workspace
member and is excluded from the repo's JS tooling. Don't treat anything here as guidance.

## Run it

```sh
composer install && php artisan migrate --seed
php artisan grout:runtime                                  # needs pnpm --filter @webnubs/host-runtime build first; prints the build it published
php artisan grout:studio                                   # the author page's build; needs Node + the workspace too
for w in container flashcard mcq ordering rating short-answer; do  # each sample's whole distribution, from its package root
  php artisan grout:install ../../widgets/$w --trust-on-first-install \
    --module=dist/webnubs-widget-$w.js --elements=dist/custom-elements.json --schema=form-schema.json --i18n=authoring
done
php artisan grout:install nubs/webnubs-estimate --manifest=nubs/webnubs-estimate/manifest.json  # module-only, verified against the manifest the nub ships
(cd ../.. && pnpm --filter @webnubs/widget-true-false grout:install)   # a widget from the nub kit: build, install, verified reinstall (packages/nub-kit/README.md)
mkdir -p storage/app/grout/manifests                        # gitignored
for w in container flashcard mcq ordering rating short-answer; do
  php artisan grout:manifest widgets/webnubs-widget-$w.js > storage/app/grout/manifests/$w.json
  php artisan grout:install ../../widgets/$w --manifest=storage/app/grout/manifests/$w.json  # every row prints "verified"
done
php artisan serve
```

The sample widgets are built by the workspace (`pnpm build`); their `dist/` directories are
gitignored build outputs. A sample installs as a whole distribution: its module, element
manifest, form schema and `en` catalog (see Authoring inputs). Installing the form schema needs
`node` and the workspace's `@webnubs/form-schema`. A module-only install, such as webnubs-estimate's,
is unchanged and needs no node.

Then open `http://localhost:8000/`. Use **localhost, not a LAN IP**: the viewer digests bytes
with SubtleCrypto, which only works in a secure context.

After pulling a change that adds tables or columns, run `php artisan migrate` again. The
persistence tables arrived that way, and so did `installed_modules.served_path` (migration
`2026_09_25_000004`; see Immutable URLs) and the authoring inputs (migration
`2026_09_25_000005`: the `installed_module_files` table and `installed_modules.source`,
`config_version` and `custom_field_tags`; see Authoring inputs), and the composition page's
working copy (migration `2026_09_28_000003`: a nullable `content_instances.draft_widgets`; see
Composing content). Then run
`php artisan grout:runtime` once, or every page answers 503 until you do, and
`php artisan grout:studio` once, or the author page answers 503 until you do.

## Immutable URLs

Every script URL this host emits either never changes its bytes or carries the digest of its
bytes. A browser or a cache that keeps a URL forever is then never wrong about it.

| URL | What it serves | Changes |
|---|---|---|
| `/grout/widgets/<hex16>/<file>.js` | An installed widget module | Never. New bytes get a new directory |
| `/grout/runtime/<build>/<file>.js` | A host-provided runtime module, a shared chunk, or `viewer.js` | Never. A new build gets a new directory |
| `/grout/studio/<build>/studio.js`, `studio.css` | The author page's Vue entry (`grout:studio`) | Never. A new build gets a new directory |
| `/author/files/<module>/<role>/<locale>/<hex16>` | An installed form schema, catalog or migrations entry, for the author page only | Never. The digest is the stored file's |
| `/grout/boot.js?v=<hex16>`, `/grout/adapter.js?v=<hex16>` | Page scripts that ship with this app | Only the query, when the file's bytes change |

**How the names are computed.**

- A widget's `<hex16>` is the first 16 hex characters of the sha256 of its bytes. It is always
  sha256, whatever algorithm the manifest pins.
- A runtime `<build>` is the first 16 hex of one sha256 over the whole output set. Files are fed
  in `strcmp` order of their relative path, each as `<path> NUL <byte length> NUL <bytes>`. The
  lengths and NULs make the input unambiguous, so two different sets cannot hash the same input.
- A host asset's `v` is the first 16 hex of the sha256 of the file, computed per request by
  `HostAsset`.

**`runtime.json`.** `grout:runtime` copies the prebuilt runtime (`GROUT_HOST_RUNTIME`, by default the
workspace's `packages/host-runtime/dist`) into a fresh directory under
`storage/app/grout/runtime-incoming/`, checks every file against that directory's own
`runtime.json` (refusing a changed byte, a missing file or an unlisted module, and publishing
nothing), adds `grout-embed.js`, names the set, and moves it to
`public/grout/runtime/<build>/` in one rename. It then records the active build in
`storage/app/grout/runtime.json` as `{"build":"<build>"}`, and the import map reads it. A missing
or malformed record, or one naming a directory that is not there, makes every content page answer
503 with `Run php artisan grout:runtime`, and no import map is rendered. Rebuilding identical
sources gives the identical build and rewrites nothing, so the command prints `unchanged`. A
build directory whose contents do not hash to its name is never replaced; the command refuses.

**`path` and `served_path`.** `installed_modules.path` is the logical path,
`widgets/webnubs-estimate.js`. It is the row's identity, and it is the name content and manifests
use. `served_path`, `widgets/1fe97789b67ba0e0/webnubs-estimate.js`, is derived from the logical path
and the bytes. The page emits a served path only when it has exactly that shape, and answers 503
naming `grout:install` otherwise.

**`grout:install` never overwrites.** Reinstalling identical bytes changes nothing on disk, not
even a file's mtime. Different bytes already at a digest path are refused, and nothing is
recorded. Bytes are copied to a temp name under `storage/app/grout/install-incoming/`, hashed
again, and hard-linked into place, and a hard link never replaces an existing name. A failed
install removes only the files it created.

**Staging stays outside the web root.** Herd's nginx serves dot-directories, so anything staged
under `public/` is fetchable by URL, including a partial build. Both commands therefore stage
under `storage/`. A rename is atomic and a hard link possible only within one filesystem, so
both commands check that `storage/` and `public/` share a device and refuse with a clear message
if they do not.

**The backfill.** Migration `2026_09_25_000004` adds `served_path`. A migration has no source
directory and no publisher manifest, so it cannot reinstall. Instead it hashes each file at its
old logical path into its digest directory, but only when the file matches the integrity the
install record already vouches for. Anything else stays null. The page then answers 503 naming
`grout:install` until you reinstall that module.

**Old digests are retained.** Installing new bytes leaves the old digest directory in place, and
a new runtime build leaves the old build. A cached page or an open tab still references the old
URLs, and deleting them would turn that page into a 404 or an integrity refusal.

**Pruning is future work.** There is no `grout:prune`. A prune would have to keep every
directory an installed row names, the active build, and anything a cached page could still
reference within a grace period.

**`?v=` is a cache key, not an immutable URL.** The server answers the current bytes for any
`v`. Herd serves `public/` with `ETag` and `Last-Modified` and no `Cache-Control`, and the app
cannot set headers on static files. So a browser may cache heuristically, and a changed URL is
the only reliable way to make it fetch new bytes. That is how a stale `boot.js` ran after a
deploy.

**`boot.js` imports bare specifiers.** It imports `@webnubs/viewer` and `grout-host/adapter`, and
both are in the nonced import map, pointing at `runtime/<build>/viewer.js` and
`adapter.js?v=<hex16>`. The map is then the one place a URL is chosen. A relative import would
resolve against `boot.js`'s own URL and drop the version. The keys are bare, so they cannot
match the viewer's `blob:` widget imports.

## The install record is not a publisher manifest

With no arguments, `grout:manifest` prints this host's install record: every installed module.
That verifies a reinstall only from a directory holding all of them. `grout:install` refuses any
other directory, names the first missing file, and installs nothing. That refusal is the
installer working: a manifest naming a module that is not there must be refused.

To reinstall one distribution, verify it against a manifest naming only its modules. That is
either the publisher's, as `nubs/webnubs-estimate/manifest.json`, or a per-path export of what the
first install recorded:

```sh
php artisan grout:manifest widgets/webnubs-widget-mcq.js > manifest.json
php artisan grout:install ../../widgets/mcq --manifest=manifest.json
```

The export carries the module's `source` and `files` (see Authoring inputs), all relative to the
directory it was installed from, so reinstall from that same directory.

Naming a path that is not installed is an error: it goes to stderr, and nothing is printed on
stdout.

The manifest shape and this distinction belong to this host, not to the specification (F-03).

## Authoring inputs

A module installs as a widget **distribution**: the module plus the files an authoring surface
reads. Each of them is hash-verified before anything is placed, checked, stored privately and
recorded. The author page reads them, served only to it (see The author page).

**The manifest shape.** A module entry may carry two more members. The shape is this host's, not
normative (F-03), and a module-only manifest is still valid exactly as before.

```json
{ "modules": [ {
    "path": "widgets/webnubs-widget-mcq.js", "source": "dist/webnubs-widget-mcq.js",
    "integrity": "sha256-…", "title": "webnubs-widget-mcq.js",
    "files": [
      { "role": "element-manifest", "path": "dist/custom-elements.json", "integrity": "sha256-…" },
      { "role": "form-schema", "path": "form-schema.json", "integrity": "sha256-…" },
      { "role": "catalog", "locale": "en", "path": "authoring/en.json", "integrity": "sha256-…" }
    ] } ] }
```

- `source` is the module's path inside `--from`. It defaults to the basename of `path`, which is
  the old behaviour. A module entry may also say `"role": "module"`; any other role is refused.
- Each file has a `role`, a `path` relative to `--from`, an `integrity`, and a `locale` if it is
  a catalog. A locale on any other role is refused.

**The four roles.**

| Role | Stored as | Hash coverage required by |
|---|---|---|
| `element-manifest` | `custom-elements.json` | AUTHORING-004 |
| `form-schema` | `form-schema.json` | FORM-002 |
| `catalog` | `<locale>.json` | FORM-029 |
| `migrations` | `migrations.js` | MIGRATE-010 |

A mismatch on any one file, a catalog included, refuses the whole install. The refusal names
the file, its role, the requirement above and INTEGRITY-002. A module has at most one element
manifest, one form schema and one migrations entry, and at most one catalog per locale.

**Paths.** Every path, a file's `path` and a module's `source` alike, goes through one resolver.
Each segment must match `^[A-Za-z0-9][A-Za-z0-9._-]*$`, so `.`, `..`, empty and dot-leading
segments never resolve. A NUL, a backslash or a leading `/` is refused. So are a file without the
role's extension (`.js` for a module or migrations, `.json` otherwise), a symlink, and anything
whose real path leaves `--from`. A locale must match `^[a-z]{2,3}(-[A-Za-z0-9]{1,8})*$`. It is the
only value from a manifest that reaches a stored name. A JSON file over 1 MiB is refused before
it is hashed.

**Trust-on-first-install learns the layout only from flags,** each relative to `from`, and never
infers one:

| Flag | Names |
|---|---|
| `--module=` | The module. Without it, every `*.js` directly in `from`, as before |
| `--elements=` | The element manifest |
| `--schema=` | The form schema |
| `--i18n=` | A directory. Every `*.json` directly in it is a catalog, and its basename is the locale |
| `--migrations=` | The migrations entry |

File flags need exactly one module: name it with `--module` when `from` holds more than one
`*.js`. They are refused together with `--manifest`, which already lists every file. An `--i18n`
directory with no `*.json` is refused. For a sample widget, `from` is the package root, as in
Run it.

**Private storage.** Files are stored under `storage/app/grout/authoring/<hex16>/<canonical
name>`, where `<hex16>` is the first 16 hex characters of the file's sha256. They are never
stored under `public/`, for three reasons:

- no URL exists for the migrations entry, so no page can reference it (MIGRATE-011);
- a controller can serve them with headers a static file here cannot get;
- they are inputs to an authoring surface that will need access control, and a public URL
  cannot be retracted.

They follow the module rules. A file is never overwritten, identical bytes change nothing, and
different bytes already at a digest path are refused. Old versions stay on disk. Each file is
recorded in `installed_module_files` with its role, locale, integrity, stored path and source
path.

**The form schema install gate.** `FormSchemaGate` runs `node scripts/check-form-schema.mjs`
against the workspace's `packages/form-schema/src/verify.js`. It passes the schemas on stdin, as
one batch across the whole install. Every rule runs in that package's `verifyFormSchema`, and the
script only labels each problem with its rule. A schema is refused if it:

- uses `pattern` or `patternProperties` anywhere (FORM-041);
- uses `$dynamicRef` or `$dynamicAnchor` (FORM-019);
- declares a `format` outside §8.1 (FORM-020);
- is not a valid JSON Schema 2020-12 document (FORM-005);
- lacks an integer top-level `configVersion` of at least 1 (FORM-004).

Each problem is one line:

```
<file> of <module>: <rule> at <JSON pointer, or "(document root)">: <message>
```

The gate fails closed. If it cannot run (no verifier, a non-zero exit, a timeout, or output that
is not one well-formed verdict per schema), the install is refused and nothing is installed. A
module-only install never invokes it. A catalog must be a flat key-to-string JSON object
(FORM-028), refused in the same line format.

**The custom-field tag set** (AUTHORING-004) is derived from the verified element manifest's
`custom-element-definition` exports. A widget's own class declaration with a `tagName` is not a
registration, because the host registers that element under a name of its own choosing
(MODULE-016). The set is stored in `installed_modules.custom_field_tags`: null when no element
manifest was installed, `[]` when one was and it defines none. Every sample stores `[]`. A name
that is not a valid custom element name, or that is reserved (`font-face` and so on), is refused
with its pointer. The studio receives the set as `customFieldTags`.

**Migrations are authoring-only** (MIGRATE-009 to 011). A migrations entry is installed,
hash-verified and recorded, and no sample publishes one. The render path reads no file row:
`ViewerConfiguration` reads only `installed_modules` columns.

**MIGRATE-035 is enforced by this host.** Each module installed with a form schema records its
`configVersion`, and the page's manifest entry carries it as `{title, configVersion}`. The
reference viewer accepts that number and never compares it. So the host compares every widget
entry, container children included, against its module's installed `configVersion`. On a
mismatch it refuses the whole page (ENVELOPE-005) with a plain-text 503 naming both numbers.
A module installed without a form schema, such as webnubs-estimate, has no number, and that absence
is never a refusal.

**A reinstall replaces the module's file rows** with exactly what that install verified. A
module-only reinstall of a sample therefore drops its schema, catalogs and element manifest from
the record, and its `configVersion` with them. Reinstall a sample with the exported manifest.

## The author page

`/author/content/{content}/widgets/{widget}` edits ONE widget entry's config in an existing
content instance, in the WebNubs editor (`@webnubs/editor`'s `WebNubsEditor`, imported from its
built `dist/` as any host would), which previews it through the runtime viewer, and publishes it.
The page itself is the editor, a Publish button that asks the editor's `check()` and then PUTs,
and this host's sentence for each of its server's refusals, handed back to the editor as
`problems`. Adding, ordering and removing widgets, and containers'
slots, are the composition page's (see Composing content).

**It edits the authoring copy.** That is the composition draft when one exists
(`ContentInstance::authoringWidgets`), and otherwise the published `widgets`, exactly as before
drafts existed. So an entry added by composition can be opened and configured before it is ever
published, and a save under a pending draft joins the draft instead of overwriting what learners
see; the page then says so, with a link to the composition page, and learners see the edit only
after Publish. With no draft, a save writes `widgets` in one UPDATE, as it always did. The
conformance tier's authoring adapter creates its content with no draft, so it is unaffected.

**It is on only where authoring is enabled.** `config('grout.authoring.enabled')` must be
strictly `true`. It defaults to true only when `APP_ENV` is `local`, and
`GROUT_AUTHORING_ENABLED=true|false` overrides it. Otherwise every author route (the page, its
save and its files) answers 404, and content pages carry no author links. There is no
authentication: the page says it is an unauthenticated local authoring surface, and anyone who
can reach the host can change its content through it. With authoring on, each content page
lists `Edit {widgetId} (unauthenticated, local)` for every entry whose module was installed with
a form schema, read from `installed_modules.config_version` alone.

**`grout:studio`.** It mirrors `grout:runtime` step for step. Node runs
`scripts/build-studio.mjs` from the workspace root, building `resources/studio/main.js` (a small
Vue entry: `AuthorPage.vue` over `@webnubs/editor`, and plain modules) in Vite's app mode with
`@vitejs/plugin-vue`.
Both are loaded by path from `apps/studio-harness/node_modules`, never through a package
manager. Every bare specifier imported under `resources/studio` is resolved as though the
harness's own entry imported it, so the page gets the harness's one Vue and each package's own
export conditions, so `@webnubs/editor` resolves to its built `dist/` (build it first:
`pnpm --filter @webnubs/editor build`, which `pnpm build` does). Vue and the editor are bundled.
`@webnubs/viewer` is not: the editor assembles its specifier at run time, so no bundler resolves it
and the page's import map sends it to the runtime's `viewer.js`. The output is `studio.js` and `studio.css` (and `studio-*.js` chunks, if
any), with no source map, no banner and no timestamp. It is staged under
`storage/app/grout/studio-incoming/`, named by the same tree digest as a runtime build, moved to
`public/grout/studio/<build>/` by one rename, and recorded in `storage/app/grout/studio.json`.
Two builds of the same sources, in two places, give one id; a rebuild prints `unchanged`. It
needs `node` and the workspace, with `pnpm install` run there.

**The routes.**

| Route | What it is |
|---|---|
| `GET /author/content/{content}/widgets/{widget}` | The page, under the same CSP middleware as every page. 404 when the entry does not exist or its module has no form schema (FORM-001); 503 naming the command without a studio build |
| `PUT /author/content/{content}/widgets/{widget}` | The save. CSRF-protected, `throttle:grout` |
| `GET /author/files/{module}/{role}/{locale}/{digest}` | An authoring file, by identity |

**The page.** Its CSP header is the content page's, apart from the nonce: `script-src` carries
neither `'unsafe-eval'` nor `'unsafe-inline'`. Its import map is the render path's own, nonced.
Its one module script is `grout/studio/<build>/studio.js`. It carries one inert
`<script type="application/json" id="grout-author-data">` block:

- `content {contentInstanceId, title}`;
- `widget {widgetId, module, config, configVersion}`, the entry as stored (`{}` stays `{}`);
- `module {path, configVersion, customFieldTags}`, the install record's facts;
- `files {formSchema, catalog, migrations}`, digest-bearing `/author/files/...` URLs, a URL or
  null for the catalog of the active locale and for the migrations entry;
- `locale` (the app locale, which is also `<html lang>` and so the viewer's `contentLanguage`);
- `save {url, csrfToken}`, `contentUrl`;
- `preview {origins, manifest, content}`, what the preview hands the viewer.

On open the page fetches the form schema and catalog, imports a migrations entry if there is one
(same origin only), and runs `@webnubs/migrate`'s chain from the entry's `configVersion` to the
installed schema's (MIGRATE-033). FormRoot's notice reports the applied chain (MIGRATE-046).
Field labels resolve through the studio's resolver: the widget's catalog for the active locale,
then the key verbatim (FORM-031..034; there is no override catalog). The page does not refuse an
entry at another `configVersion`; the render path does (MIGRATE-035), and this is where such an
entry is migrated.

**The widget's own check.** Before anything is sent, the page asks the widget itself
(LIFECYCLE-031 in the element contract). It loads the entry's class through the runtime viewer's
`loadWidgetClasses`, by the same reference rules, install gate and verified registration the
preview mounts it with, and passes `WidgetClass.checkConfig` to FormRoot as `checkConfig`. FormRoot
asks it at publish, after its own gates, and lists each problem against the field its pointer
names: fill-in-the-blanks with `{fence}` is refused at the passage, with the `{{answer}}` syntax.
A widget that declares no check is not refused. A class that cannot be loaded, a check that
throws, or one still loading refuses with a reason rather than publishing unchecked. The server's
checks below are unchanged; it cannot run widget code.

**The save.** The body is exactly `{"config": ..., "configVersion": <int>}`, decoded in object
mode. The server decides in this order, and each refusal writes nothing:

1. over 1 MiB: 413; not JSON, nested deeper than 64, not exactly those two keys, or a
   `configVersion` that is not an integer: 422 `{"ok":false,"reason":"malformed"}`;
2. a `configVersion` other than the installed schema's: 200 `config-version` (MIGRATE-037);
3. needs-attention, with the studio's own `deriveNeedsAttention`: 200 `needs-attention` (MIGRATE-044);
4. validation, with `@webnubs/content-validate`, the validator the browser uses: 200 `invalid` (FORM-026);
5. one transaction: the row re-read, the one entry's `config` and `configVersion` replaced in
   one literal, saved through `AsContentWidgets` in one UPDATE. The answer is exactly
   `{"ok":true}`.

Steps 3 and 4 run `scripts/check-content.mjs` in node (`ContentCheck`), against the form schema's
bytes re-verified against the install record. This runs inside the web server, whose PATH may have
no `node` (Herd's PHP-FPM has none). So the host configures itself: `grout:runtime` and
`grout:studio`, run from a shell, record the node that ran them in `storage/app/grout/node.json`
(`{"binary": "<realpath>", "version": "<process.version>"}`, rewritten only when it changes). The
check uses `GROUT_NODE` if set, else that record if it names an executable file, else `node` on
PATH. If node still cannot start, every save answers 503 and writes nothing, and the log names the
binary chosen and why. A check that cannot run, times out or answers
anything but the exact verdict shape, or schema bytes that no longer match, answer 503
`{"ok":false,"reason":"unavailable"}`. A refusal is `{"ok":false,"reason":...,"problems":[{"pointer","message"}]}`.
A missing CSRF token, or `Sec-Fetch-Site: cross-site`, answers 419. The page lists each refused
field by its catalog label; activating one moves focus to its control. Two authors saving one
entry: the last write wins.

**The files.** `AuthoringFileController` finds a file by (installed module id, role, locale) and
never builds a path from the request. The role is `form-schema`, `catalog` or `migrations`; the
element manifest is never served, because the page takes the tag set from the install record.
The digest must be the row's current one. The bytes are read once from the row's own stored path
(canonical shape, not a link, inside the authoring root), hashed with the row's own algorithm,
and compared before one byte is sent; a mismatch is a 503 with no bytes. Responses carry
`Content-Type` (`application/json` or `text/javascript`, `charset=utf-8`),
`X-Content-Type-Options: nosniff` and `Cache-Control: private, max-age=31536000, immutable`.
Nothing on the render path references this route or reads `installed_module_files` (MIGRATE-011).

**The preview.** It renders through the runtime's `viewer.js`, imported by bare specifier through
the page's import map, never bundled. It is given no adapter and no sink, the viewer's own
standalone mode: learner state and telemetry stay in memory, and nothing reaches `/grout/state`,
`/grout/events` or `/grout/incidents`. The viewer logs `[viewer] no adapter was supplied` with
`console.error` on each render; that is its documented operator diagnostic. The preview shows
only a document that validates whole, updates 300 ms after edits go quiet, keeps the last
renderable version when the current one is not, and says that nothing in it is saved. The edited
entry is resolved as the render path resolves it but without the MIGRATE-035 comparison; a
container's children follow it, compared.

**Limits.**

- No authentication. The surface is local-only by default and says so.
- No asset picker. The asset field's pick control is disabled, nothing on the page grants
  `pickAsset`, and an asset is referenced by typing its address.
- No custom fields beyond the empty tag set every sample installs.
- Widgets, their order and a container's slots are edited on the composition page, not here.
- No override catalog (FORM-035).
- The last write wins per entry.

**Theme.** When the widget declares theming tokens (its element manifest's `cssProperties`,
recorded at install), the form ends with a Theme section: an input per token, starting from the
host's values (labelled "Host value") where the Widgets page set any, else the widget's
defaults. Edits show in the preview at once, unsaved, over the host's values. Publish sends them
with the config as the entry's `tokens`; an empty set removes them. On a container's entry the
section themes the whole group. When the host has turned author theming off for the widget the
section is absent, and a publish sends no `tokens`, so the entry's stored ones are kept for when
it is turned back on. The server checks their shape only (`TokenShape`); the viewer applies a
value only to a declared token and only when it suits the token's syntax.

## Widget names

Wherever grout-host lists or heads a widget (the Widgets page, the composition page's module lists
and widget list, the author page) it shows the name the widget gives itself: its form schema's
root `x-grout.name`, a key resolved in its catalog for the app's locale (FORM-042, FORM-043). A
module with no form schema, a schema that names nothing, no catalog for the locale, or a file that
fails its install record shows the title it was installed with instead: a manifest's `title`, or
the file name. A key the catalog lacks shows as the key. Read when the page is drawn, so a
reinstall that changes the catalog changes the name with nothing else to do.

## The Widgets page

`/author/widgets`, behind the same local-only switch as the author pages (no authentication),
linked from the composition page. It lists every installed widget by name, the ones that
declare tokens first. Each of those is folded under a summary of how many values are set and
whether authors may theme it; opened, it shows the same Theme section the author page uses, with
the host's values, and a "Let authors theme this widget" switch; each widget has its own Save. The values are stored
in `widget_themes`, keyed by the module's logical path, so a reinstall at a new version keeps
them; a value for a token the new version no longer declares is ignored by the viewer with a
diagnostic. Every viewer this host boots (the content page, the framed page, the author page's
preview) gets them as `createViewer`'s `tokens` option, keyed by digest: the host's values under
any author's, and author theming off where the host said so (ENVELOPE-038). A learner who asks
for more contrast gets the widget's own colours either way (A11Y-030).

`PUT /author/widgets/theme` takes exactly `{path, values, authorTheming}` and answers
`{ok: true}`; 422 `{ok: false, reason: "malformed"}` for any other shape or a `values` that is not
an object of `--name` to text of at most 128 characters; 422 `not-installed` for a path with no
install record; 413 over 1 MiB; 419 without the CSRF token.

A widget installed before its declarations were recorded (2026-12-11) shows "Nothing to theme"
until it is reinstalled.

## Composing content

The composition page builds content in the host: a content instance, its widgets and their
order, and containers with labelled slots, policies and gates, then publishes it to learners. No
seeder is needed. It is gated exactly like the author page (`AuthoringEnabled`: 404 unless
`grout.authoring.enabled` is strictly `true`), unauthenticated, under the same CSP, and every
write needs the CSRF token.

**The routes.**

| Route | What it is |
|---|---|
| `GET /author` | The content list (never conformance content), with "New content" and a Copy form per row |
| `POST /author/content` | `{title}` creates content; `{title, copyOf}` copies one |
| `GET /author/content/{content}` | The composition page: the authoring copy's widgets in order |
| `GET /author/content/{content}/containers/{widget}` | One container's editor |
| `POST /author/content/{content}/widgets` | Add: `{module, name}`, or `{module, name, container: {aggregationPolicy, unattemptedChildPolicy}}` |
| `POST /author/content/{content}/move` | `{widgetId, direction: "up" \| "down"}` |
| `POST /author/content/{content}/duplicate` | `{widgetId}` |
| `POST /author/content/{content}/rename` | `{widgetId, newWidgetId}` |
| `POST /author/content/{content}/remove` | `{widgetId}` |
| `PUT /author/content/{content}/container` | `{widgetId, slots, aggregationPolicy, unattemptedChildPolicy, gates}` |
| `POST /author/content/{content}/publish` | `{}`; `{"dryRun": true}`: every check, nothing written, answers `{ok, check, revision}`; `{"revision"}`: publish only that revision of the draft |
| `POST /author/content/{content}/discard` | `{}` |

The JSON routes are `throttle:grout`, like the author page's save. A widgetId travels in the
body, never in these URLs. Every verdict about the content is HTTP 200: `{"ok":true,"focus":...}`
(publish and discard answer `{"ok":true}`, create `{"ok":true,"url":...}`), or
`{"ok":false,"rule":...,"message":...,"problems":[{rule, pointer, message, widgetId?, editUrl?}]}`,
where `rule` names the requirement or the host rule refused. A 4xx is only a request that is not
an operation: 404 (authoring off, unknown content or widget, or conformance content, which is
never composed), 413 over 1 MiB, 419 no CSRF token or `Sec-Fetch-Site: cross-site`, 422 not
exactly the operation's JSON object. A check that cannot run answers 503
`{"ok":false,"reason":"unavailable"}`.

**Draft and publish.** Composition writes land in `content_instances.draft_widgets`, the
content's working copy, created from `widgets` on first use; null means nothing is pending.
Learners keep seeing `widgets` until Publish. The reason is that every sample leaf's form schema
has required fields with no default, so every added leaf starts out needing attention (MIGRATE-044):
without a separate publish step an added widget would either reach learners needing attention or
the page would have to refuse to render it, which MIGRATE-045 forbids. Publish re-checks the whole
draft, then per entry: its `configVersion` is its module's installed one (MIGRATE-035), nothing
needs attention (MIGRATE-044), and the browser's own validator accepts it (FORM-026), the last two
in node exactly as the author page's save runs them. Every problem across every entry is listed,
each linked to its editor.

**The widgets are asked too, in the browser (LIFECYCLE-031).** The page's Publish button first
posts `{"dryRun": true}`, which runs every check above, writes nothing, and answers the current
draft's `check` data (each entry as the viewer resolves it, the install records it uses, each
editor link) and its `revision`, a digest of the draft's stored bytes. Then it imports the runtime
viewer (the page carries the render path's import map, nonced), loads each entry's class with
`loadWidgetClasses` and asks `checkConfig`. Any problem refuses the publish before it is sent:
rule `widget-check`, the widget, the pointer, the widget's own message, and the editor link. Only
then does it post `{"revision": …}`; a draft that changed since the dry run is refused
(`host:draft-changed`) rather than published unchecked.
The server's Publish does not run widget code; it cannot. A client that posts `{}` directly skips
the widgets' check, and the widget then refuses the content at render, as it always did. If there is none, the draft's bytes become `widgets`' bytes in one
transaction and the draft is cleared. Discard clears the draft. The render path, the state, event
and incident routes, the operator page and the conformance tier read `widgets` only;
`CompositionTest` fails if anything under `app/` other than `ContentInstance` and
`ContentComposer` names `draft_widgets`.

**Every write is checked whole.** `app/Grout/Authoring/ContentComposer` owns every operation. It
re-reads the row inside one transaction, applies the operation to the authoring copy, and checks
the whole resulting widget list before writing it:

1. the host's own rules: each entry's keys are a subset of the eight §4 and §11 keys, with the
   first four present (anything else is `ENVELOPE-028`, and its message names `ENVELOPE-027` for
   `order`, `index` or `position`); a non-empty string widgetId (`ENVELOPE-007`); an installed
   module that is not the conformance probe (`host:module-not-installed`, `host:probe-module`); an
   integer `configVersion` of at least 1 (`ENVELOPE-029`); policies and gates only on an entry
   with `slots` (`host:container-keys-without-slots`); and the container rules below;
2. `StructureCheck`, which runs `scripts/check-structure.mjs` in node: `@webnubs/content-validate`'s
   `validateEnvelopeStructure` (`ENVELOPE-007` for a duplicate widgetId; `ENVELOPE-031` for a
   dangling, doubly claimed or self-claimed child or a repeated slotId; `host:one-nesting-level`
   for a container in a container, the viewer's one-level bound) and the reference viewer's own
   `checkGates` (`CONTAINER-028` for an aspect outside the set, `ENVELOPE-035` for everything else
   in the gate grammar). One rule set, so the composer refuses exactly what the learner page
   would refuse.

A refusal writes nothing. A structure check that cannot run, times out or answers anything but
`{"faults":[{code, pointer, message}]}` writes nothing and answers 503.

**The operations.**

- **Create** mints a fresh `contentInstanceId` from the title (ENVELOPE-006, ENVELOPE-010),
  publishes nothing, and starts an empty draft. A title is refused (`host:title`) when it is
  blank, over 200 characters, or carries a control character. Content with nothing published is
  not on the learner index.
- **Copy** (`copyOf`) mints a fresh `contentInstanceId`, keeps every widgetId, and puts the
  source's authoring copy in the new draft; nothing is published and no learner state is copied.
  State is keyed by the (content, widgetId) pair, so the same ids in a new instance collide with
  nothing. Missing or conformance content is `host:no-such-content`.
- **Add** appends an entry from an installed module with `config` `{}` and `configVersion` the
  installed form schema's, or 1, the ENVELOPE-029 floor, for a module installed without one (such
  as webnubs-estimate). The starting config is `{}`, never the schema's `default`s: the defaults the
  samples declare are on optional fields, and MIGRATE-040 already counts a required field with a
  default as filled, so `{}` needs attention for exactly the required fields with no default.
  The page's Add control offers only modules with a form schema, and names the others below it
  ("Not offered: … installed without an authoring form"), because nothing here could configure
  them. The server still accepts such a module (the seeded pages and container children use the
  estimate), and the widget's own check refuses its `{}` at Publish.
- **Move** swaps an entry with its neighbour. Order is array order and nothing else; no key
  records a position (ENVELOPE-027). Past either end: `host:order-boundary`.
- **Duplicate** inserts the copy right after its source, with a fresh widgetId (ENVELOPE-009)
  and a deep copy of every value (`{}` stays `{}`). A container copies with `slots: []`, both
  policies and no gates, because a child appears in exactly one place.
- **Rename** rewrites every slot `childWidgetId` naming the old id in the same write.
- **Remove** is refused while a slot holds the widget (`host:slotted-child`, naming the container
  and the slot), and for a container that still has slots (`host:container-not-empty`): the
  alternative, taking it out of the slot too, would silently change a second entry and drop any
  gate on that slot. Discard is the undo until Publish.

**Ids.** A generated id is a slug of the name (or the module, the label or the title), cut to 40
characters, then `-` and four characters starting with a letter: `seconds-per-day-7k2q`. It never
takes an id already in the content, published or drafted, or one with stored learner state here.
An author-chosen id (Rename) is refused when it is:

- empty (`ENVELOPE-007`), or already another entry's id (`ENVELOPE-007`);
- positional (`ENVELOPE-008`): digits alone, or one of widget, entry, item, element, position,
  pos, index, idx, step, slot, part, question, q, no, number or n, then at most one separator
  (`-`, `_`, `.` or a space), then digits, compared case-insensitively. ENVELOPE-008 cannot be
  decided in general, so this pattern is the host's reading;
- `.` or `..` (unaddressable in a URL path), over 100 characters, carrying a control character or
  U+2028/U+2029, or with leading or trailing whitespace (`host:id-policy`);
- retired (`host:id-retired`): published but removed in the draft, or holding stored learner
  state in this content with no current entry. The host cannot tell an undo from reuse, and
  silently adopting another widget's state corrupts it.

**Containers.** Nothing machine-readable says a module is a container, so the host infers it:
"Add a container" offers, and the server accepts, only a module whose verified element manifest
declares at least one slot on a custom-element declaration (the reference container declares
`«slotId»`; no leaf does). The manifest is read through `AuthoringFiles::verifiedBytes` on this
authoring path only; a read or verification failure means "not a container module". Such a
module is added only as a container, with both policies chosen and no default (ENVELOPE-033,
ENVELOPE-034): `host:not-a-container-module` and `host:container-needs-policies` refuse the other
two combinations. The editor edits the slots (a child from the content's non-container entries, a
label, the order), both policies and the gates (slot, observed slot, aspect, equals), and every
save is checked by these rules:

- `slots` is a list of objects with exactly `slotId`, `childWidgetId` and `label`, the first two
  non-empty strings (`ENVELOPE-031`); another key is `ENVELOPE-028`;
- the label is ENVELOPE-032's "non-empty string of plain text", read here as at least one
  non-whitespace character, no control character or U+2028/U+2029, and at most 200 characters
  (`ENVELOPE-032`);
- `aggregationPolicy` is `mean`, `all-or-nothing` or `best-of`; `weighted` is refused by name
  (`CONTAINER-008`), because nothing authors a weight and the reference viewer replaces a weighted
  container's whole layout with a notice; anything else is `ENVELOPE-033`;
- `unattemptedChildPolicy` is `exclude-from-denominator` or `count-as-zero` (`ENVELOPE-034`);
- `gates` is a list (`ENVELOPE-035`), and the viewer's `checkGates` decides the rest: exactly four
  keys, both slots declared, a slot never gated on itself, an aspect of `attempted`, `responded`
  and `complete`, a boolean `equals`, and one gate per slot.

A new slot gets a slotId minted from its label; an existing slotId is kept. Gates name saved
slots, so a new slot can be gated after it is saved.

**Learner state.** No operation reads or writes a state, event or incident row, except to learn
which ids hold stored state. Reorder and duplicate never touch it. A rename leaves the widget's
stored state under the old id, which is why the page warns before a rename. A removed widget's
rows stay where they are: after the removal is published, the operator page marks each such row
as belonging to a widget no longer in the content, kept rather than deleted. Those rows still
count toward the whole-attempt total (StateStore measures every stored row), because changing that
measure would change STATE behaviour the conformance tier grades; the operator page says so.

**The page.** Blade, plus one hand-written module script, `public/grout/compose.js` (no imports,
no build, served as `?v=<digest>` by `HostAsset`). Every author value is escaped in text,
attributes and `<option>`s; the data block is inert JSON; the script builds every node with
`createElement` and `textContent` and never builds a CSS selector from an author value.
Reordering is Move up and Move down buttons, operable from the keyboard; a control that can do
nothing is not offered. Every button's name says which widget it acts on. After an operation the
page reloads, and focus lands on the moved, added, duplicated or renamed widget's heading, which
reads its id and "position N of M"; on the Widgets heading after a removal; on the Publish heading
after Publish or Discard; on the new page's heading after Create or Copy; on the editor's heading
after a container save. A refusal of any kind, a transport fault included, fills a visible summary
with the rule, the message and each problem (with a link to the widget's editor where there is
one), and focus moves to it. The container editor's rows are added, moved and removed with
buttons, from the keyboard, before Save. Each composed widget's heading notes where a container
places it; a widget's position in the list does not change where a container shows it.

**Limits.**

- No authentication; local-only by default, and the pages say so.
- No multi-author concurrency: the last write wins, and the pages say so. Each operation holds
  SQLite's write lock through its node checks (one structure check, and on Publish one content
  check per entry with a form schema). That is accepted for a local, unauthenticated surface.
- No import or export, no asset picking, and no delete-content operation.
- A module that ships no form schema (webnubs-estimate) can be added, but no host can author its
  config (FORM-001), so a composed webnubs-estimate shows its no-content message until its config is
  edited by hand.

## Where things live

| Concern | Home |
|---|---|
| Hash parsing, INTEGRITY-003 | `app/Grout/Integrity/`. `HashAlgorithm` is a closed enum, so an unknown algorithm cannot become an `Integrity` |
| Install-time verification, INTEGRITY-001/002 | `app/Grout/Installer/ModuleInstaller`. Verifies every module, places each at `widgets/<hex16>/<file>` without overwriting, then records them in one transaction |
| The manifest shape | `app/Grout/Installer/Manifest`. **Not normative**; see F-03 |
| Install record | `installed_modules` table, `InstalledModule` model (integrity cast to a value object) |
| Where a module's bytes are served | `installed_modules.served_path`, derived by `ModuleInstaller::servedPath()`. Never a key |
| A distribution's authoring inputs | `installed_module_files` table, `InstalledModuleFile` model; the bytes under `storage/app/grout/authoring/<hex16>/` (`config/grout.php` `authoring_root`) |
| The installed schema's version and the tag set | `installed_modules.config_version` and `custom_field_tags` |
| The form schema install gate | `app/Grout/Installer/FormSchemaGate`, running `scripts/check-form-schema.mjs` against the workspace's `@webnubs/form-schema` |
| AUTHORING-004's tag set | `app/Grout/Installer/ElementManifest` |
| MIGRATE-035 on the render path | `ViewerConfiguration`, refusing with `app/Grout/Viewer/ConfigVersionMismatch` (the 503) |
| Content | `content_instances` table, `ContentInstance` model. Inert JSON that names modules by installed path |
| Faithful widget `config` | `app/Casts/AsContentWidgets` |
| Resolving content to what `createViewer` takes | `app/Grout/Viewer/ViewerConfiguration` |
| Import map | `app/Grout/Viewer/ImportMap`, built from the active runtime build's own `runtime.json` |
| Runtime builds and `runtime.json` | `app/Grout/Runtime/RuntimeBuilds`. `RuntimeNotBuilt` is the 503 |
| `?v=` URLs for `boot.js` and `adapter.js` | `app/Grout/Viewer/HostAsset` |
| CSP and nonce | `GroutContentSecurityPolicy` middleware, `CspNonce` scoped singleton |
| Host-provided runtime modules | `@webnubs/host-runtime`: its `dist/runtime.json` names every specifier, file, integrity and substrate version; `grout.host_runtime` says where it is |
| Browser boot | `public/grout/boot.js`, about 70 lines, importing by bare specifier. The server has already resolved everything |
| Learner identity | `app/Grout/Learner/`. `LearnerResolver` is the seam; `SessionLearnerResolver` is the default |
| Learner state and the whole-attempt measure | `app/Grout/State/AttemptRecord` (the one encoder and byte measure) and `StateStore` |
| Stored state, events, incidents | `learner_states`, `learning_events` and `state_incidents` tables; `LearnerState`, `LearningEvent` and `StateIncident` models |
| The browser adapter | `public/grout/adapter.js`. Hand-written, no build, no imports |
| The operator page | `/operator/content/{content}`, `OperatorController`, `resources/views/operator/show.blade.php` |
| The author page | `Grout\AuthorController`, `resources/views/author/show.blade.php`, the Vue entry in `resources/studio/` |
| Its gate | `app/Http/Middleware/AuthoringEnabled`, `config/grout.php` `authoring.enabled` |
| Its build and `studio.json` | `grout:studio`, `scripts/build-studio.mjs`, a second `RuntimeBuilds` bound as `grout.studio.builds` |
| Its authoring files | `Grout\AuthoringFileController`, `app/Grout/Authoring/AuthoringFiles` (lookup, URL, verify-on-serve) |
| The save's server check | `app/Grout/Authoring/ContentCheck`, running `scripts/check-content.mjs` |
| The preview's viewer inputs | `ViewerConfiguration::previewFor` |
| The save's gates and one write | `app/Grout/Authoring/EntryPublisher`, shared by `AuthorController::update` and the authoring adapter |
| The open path on the server | `app/Grout/Authoring/MigrationRunner`, running `scripts/run-migrations.mjs` (`resolveBundle`, `recordsFrom`, `openEntry`, from `@webnubs/editor`'s built `dist/open.js`) under node's permission model |
| Host conformance | `conformance/` (descriptor, probe, manifest, RESULTS.md), `app/Console/Commands/Conformance/`, `ConformanceContentSeeder`, `config/grout.php` `conformance.enabled` |
| The composition pages | `Grout\CompositionController`, `resources/views/author/{index,compose,container}.blade.php`, `public/grout/compose.js` |
| Every structural operation | `app/Grout/Authoring/ContentComposer` |
| The working copy | `content_instances.draft_widgets`, read and written only through `ContentInstance` (`authoringWidgets`, `hasDraft`, `replaceAuthoringWidgets`, `writeDraft`, `publishDraft`, `discardDraft`) and `ContentComposer` |
| The whole-envelope structure check | `app/Grout/Authoring/StructureCheck`, running `scripts/check-structure.mjs` (content-validate's `validateEnvelopeStructure`, the viewer's `checkGates`) |
| Generated ids and the id policy | `app/Grout/Authoring/WidgetIds` |

## Commands

| Command | Does |
|---|---|
| `grout:runtime` | Copies `@webnubs/host-runtime`'s prebuilt `dist/` (the modules, `viewer.js`, `runtime.json`), checks every file against `runtime.json`, builds `grout-embed.js` beside them, and publishes the set as `public/grout/runtime/<build>/`. Records the build in `storage/app/grout/runtime.json`. Prints `published and active`, `unchanged`, or `already published; now active`. |
| `grout:install {from} --manifest= \| --trust-on-first-install` | Verifies, then writes each module to `public/grout/widgets/<hex16>/<file>` and each distribution file to `storage/app/grout/authoring/<hex16>/<name>`, and records them. Never overwrites a file. Fails closed: if any module or file fails, nothing is recorded and no file this run created is left. With `--trust-on-first-install`, `--module=`, `--elements=`, `--schema=`, `--i18n=` and `--migrations=` name the distribution's layout (see Authoring inputs). Prints one row per module and file, then each module's `configVersion` and custom-field tags. |
| `grout:studio` | Builds `resources/studio` (the author page) with the workspace's Vite and `@vitejs/plugin-vue`, and publishes it as `public/grout/studio/<build>/`. Records the build in `storage/app/grout/studio.json`, and the node that ran it in `node.json` (as `grout:runtime` also does). Prints `published and active`, `unchanged`, or `already published; now active`. |
| `grout:manifest [path...]` | Prints the whole install record, or only the named modules, as a manifest for `--manifest`, with each module's `source` and `files` when it has them. A path that is not installed is an error. |
| `grout:conformance:{install,operator-log,migrate,authoring,render}` | The host conformance tier's adapters: one JSON request on stdin, one JSON answer on stdout (see Conformance). Refuse unless `grout.conformance.enabled` is strictly `true`. |

## Persistence

The page hands the viewer an adapter, so a learner's answers survive a reload. The adapter is
`public/grout/adapter.js`. It talks to Laravel endpoints with a bearer token, scoped to one learner
and one content instance, and nothing else authenticates them.

### The adapter contract

The viewer README does not document this contract. It was established from the viewer's source
(`packages/viewer/src/index.js` `createViewer`, and `host.js`).

| Member | Returns |
|---|---|
| `readState(scope)` | `{ok:true, found:false}`, `{ok:true, found:true, value}`, or `{ok:false, code}` |
| `writeState(scope, value)` | `{ok:true}`, or `{ok:false, code}` with `budget`, `payload` or `transport` |
| `recordEvent(event)` | Nothing. Fire and forget, sent with `keepalive` |
| `capacityBytes` | The declared whole-attempt capacity, in encoded bytes |
| `capacityProvenance` | A string, carried and never interpreted |
| `hostBookkeepingBytes(entries)` | This store's framing for the record those entries would make |

`scope` is the viewer's bound `{contentInstanceId, widgetId}`. A widget cannot choose it.
`readState` and `writeState` never throw. A network failure, a timeout, any non-2xx status and
any body the adapter cannot read are all `transport`. A refusal code from the server is passed
through only if it is `budget` or `payload`.

The adapter also has members of this host's own: `attributeEvent`, which `boot.js` passes as the
viewer's `sink`, `reportDiscard`, `reportRefusal`, and `postEvent`, which sends an envelope that
was attributed elsewhere (a framed page attributes inside the frame).

### Endpoints

| Method | Path | Body | Answers |
|---|---|---|---|
| GET | `/grout/state/{content}/{widget}` | none | `{ok:true, found:false}` or `{ok:true, found:true, value}` |
| PUT | `/grout/state/{content}/{widget}` | `{"value": <any JSON>}` | `{ok:true}`, or 200 `{ok:false, code:"budget"\|"payload"}` |
| POST | `/grout/events` | `{contentInstanceId, widgetId, event}` | 204. 422 for a malformed event, 413 over 16384 bytes |
| POST | `/grout/incidents` | `{contentInstanceId, widgetId, reason}` | 204. 422 for a bad reason, 413 over 4096 bytes |

Refusals are HTTP 200 with `{ok:false, code}`, because the adapter treats any non-2xx as
`transport`. A store failure is recorded as a `transport` incident and answered 5xx; it is never
answered ok.

`{content}` must be an existing content `public_id` and `{widget}` must be in that content's
envelope, or the answer is 404 and nothing is written. `{widget}` admits slashes. The learner is
never taken from the request. Every route is under `throttle:grout` (300 a minute per IP).

**Bearer only.** The four routes run without the session and without CSRF, because nothing ambient
authenticates them. `GroutBearer` reads `Authorization: Bearer`: an unknown or expired token is 401
`{ok:false, code:"unauthenticated"}`, and a token used on another content instance (the route's
`{content}`, or a body's `contentInstanceId`) is 403 `{ok:false, code:"forbidden"}`. It runs before
route-model binding, so a caller without a token learns nothing about which content exists.

**Tokens.** The content page mints one per view (`App\Grout\Access\AccessTokens`): `grt_` and
256 random bits, stored only as its SHA-256 in `grout_access_tokens`, bound to the page's learner
and content, living `GROUT_TOKEN_TTL` seconds (default 7200). It reaches `boot.js` in the inert
`grout-data` block's `persistence` section, never in an inline script. On a 401 the adapter calls
`onAuthExpired` once (concurrent 401s share the call) and retries that request once. grout-host's
page answers it with `POST /grout/tokens`, which is session + CSRF and is sent the refused token:
the bearer endpoints do not touch the session, so the session can lapse while a learner works, and
the refused token is what keeps them the same learner (see the learner resolver seam). The CSRF
token travels in `persistence` for that one call. Expired rows are pruned daily by the scheduler
(`routes/console.php`); a deployment runs `php artisan schedule:run` from cron, as any Laravel app.

### Capacity

The declared capacity is **65536 bytes**, with provenance `grout-host-database`. Set it with
`GROUT_STATE_CAPACITY_BYTES` (`config/grout.php`, `persistence.capacity_bytes`).

- It is one total per learner and content: every stored widget plus the record's framing
  (STATE-011/012).
- It is measured in encoded UTF-8 bytes, never characters (STATE-008/009).
- A write that would take the total over capacity is refused whole with `budget`. Nothing is
  written or shortened, and a `write_refused` incident records the numbers (STATE-014..018).
- The check runs under a per-attempt cache lock, inside a transaction. Success is answered only
  after commit.
- STATE-010 obliges a host to accept at least 4096 bytes. `StateStore` refuses a smaller
  configured capacity at construction, and the error names STATE-010.
- A PUT body over 4 × capacity is refused as `budget` before it is decoded. The worst JSON
  escape expansion is 3:1, so an unpadded body over about 3 × capacity cannot hold a value that
  fits.

### Concurrency

A browser sends a page's requests in parallel. One Check in `webnubs-estimate` fires three event
POSTs and a state PUT at once, and PHP-FPM serves them together against one SQLite file. The
session, the rate limiter's counter, the cache lock and the tables all live in that file. So the
`sqlite` connection in `config/database.php` sets:

- `transaction_mode` `IMMEDIATE`. A DEFERRED transaction that reads and then writes, as the
  rate limiter's counter does, gets "database is locked" at once when another writer holds the
  lock. SQLite does not consult the busy handler for that upgrade.
- `journal_mode` `wal` (`DB_JOURNAL_MODE`), so readers run beside the one writer.
- `busy_timeout` 5000 ms (`DB_BUSY_TIMEOUT`), so a writer waits for the lock instead of failing.

Before this, a Check in Chrome lost two of its three events and the PUT answered 500. PHPUnit
cannot show this, because it sends one request at a time. `tests/concurrency/burst.sh` sends a
parallel burst to the running host:

```sh
tests/concurrency/burst.sh                      # 12 event POSTs + 4 PUTs to https://grout-host.test
EVENTS=40 PUTS=12 tests/concurrency/burst.sh    # heavier
```

It passes when every response is 2xx, every PUT is `{"ok":true}`, every event is stored, and
`laravel.log` gained no "database is locked" line.

### Framing

The stored record is one JSON object, `{widgetId: value, …}`, with keys sorted. Its framing is
`{` and `}`, each quoted key and its colon, and a comma between entries. `hostBookkeepingBytes`
reports exactly that framing to the viewer's allocator. The server computes it in
`AttemptRecord::framingBytes`, and the browser computes it with `TextEncoder` over
`JSON.stringify`, because the viewer exports no byte measurement this page can reach.

The two must agree byte for byte. `StateFramingPinTest` runs `adapter.js` itself in `node` and
compares it with `AttemptRecord` for hostile widget IDs (quotes, backslashes, slashes,
multibyte, U+2028 and U+2029, control characters). It runs `node` rather than reading a shared
fixture so that `php artisan test` catches drift on either side. `AttemptRecord` sets
`JSON_UNESCAPED_LINE_TERMINATORS` for this reason: without it, PHP escapes U+2028 and U+2029
where `JSON.stringify` does not.

Stored values are decoded in object mode, never assoc, so `{}` stays `{}` and `{"0":"z"}`
stays an object.

### Faithful config

Authored content is read the same way. `ContentInstance::widgets` uses the `AsContentWidgets`
cast, which decodes in object mode. Each widget's `config` reaches the page's `grout-data`
exactly as authored: `{}` stays `{}`, and `{"0":"z"}` stays an object. The old `array` cast turned
them into `[]` and `["z"]`. It is a class cast rather than Laravel's `object` cast, because that
cast's dirty check treats `{}` and `[]` as equal and silently drops an update between them.

### The learner resolver seam

`App\Grout\Learner\LearnerResolver` has one method, `current(Request): string`, which
returns an opaque learner key. Every state, event and incident row is scoped by it.

The default, `RequestLearnerResolver`, answers a verified bearer token's learner, and otherwise
`SessionLearnerResolver`'s. That keeps a random 128-bit key in the session. It is not the
session ID, so rotating the session does not orphan state, and it appears in no response or
page. When the session expires (120 minutes) an anonymous learner's state is orphaned. That is
inherent to an anonymous learner.

A platform with authenticated users rebinds the **page** learner, the one a content page mints a
token for, with one contextual binding in a service provider:

```php
$this->app->when(RequestLearnerResolver::class)
    ->needs(LearnerResolver::class)
    ->give(PlatformUserLearnerResolver::class);
```

Not `LearnerResolver` itself: that is `RequestLearnerResolver`, which answers a bearer request with
its token's learner whatever the page learner is. A token refresh (`POST /grout/tokens`) takes the
learner from the refused token while it is within `GROUT_TOKEN_REFRESH_GRACE` (default a day),
otherwise from a page learner that already exists, and otherwise refuses with 401; it never
invents a learner. `LearnerSeamTest` holds both halves.

### Telemetry attribution

The viewer derives each event's widget context (TELEMETRY-021) and hands it to its `sink`, not
to `adapter.recordEvent`, which receives the event alone. So `boot.js` passes
`adapter.attributeEvent` as the sink. The adapter remembers the context per event object and
reads it back in `recordEvent`. An event it never saw is sent with `widgetId: null`, never
misattributed. Events are stored as received, with nothing added. The learner join is the
`learner_key` column, and identical events are two rows.

### Discards

A widget reports state it had to discard with a composed, bubbling `webnubs-state-discarded`
DOM event. `boot.js` listens on the viewer root before boot. It finds the widget by walking the
event's composed path through `viewer.internals.contextTable`, never from the event itself, and
posts the discard. The server forces the incident's kind to `discarded`.

### Refused writes the server never sees

The viewer's allocator refuses an over-budget write in the browser, before the adapter, so the
server's own budget refusal never runs for it. The viewer reports it on its operator channel,
`createViewer({logger})`, as `logger.error(message, report)`. `boot.js` passes
`createOperatorLogger` (in `adapter.js`), which forwards every call to the console unchanged
and, when the second argument has the shape of an allocator report of a refused write, posts one
`{kind: "write_refused", code: "budget", detail}` incident per widget per page load (STATE-018).
It recognises the report by its shape and never by the message. A report whose shortfall is 0 is
the store's own refusal, which the server has already recorded, so it is not posted.

`POST /grout/incidents` accepts that shape and nothing wider: `write_refused` with `budget` only,
for the session learner and a widget in the envelope, with `detail` exactly the report's six
numeric fields. It records it with `source = client-reported`. Every other kind, code and member
is a 422, and a client still cannot choose the learner.

### The operator page

`/operator/content/{content}`, linked from each content page, shows this session's learner:
each widget's stored state and byte size, the whole-attempt total against capacity (from the
same `AttemptRecord` measure the write path refuses on), the last 50 events, and the incidents,
each with its source: observed by this server, reported by the widget (a discard), or
client-reported (a write the viewer in the learner's browser refused).
For content with a container it also lists each container's slots, with each child's stored
bytes, its policies and its gates (see Containers). A stored row whose widget the published
content no longer carries is marked as belonging to a removed widget: kept, not deleted, and still
counted in the whole-attempt total (see Composing content).
It is under the Grout CSP and escapes every stored value.

**It is a single-learner debug view, not an access-controlled operator console.** There is no
authentication, and there is no view across learners. It says so on the page.

### Known limits

- Widget IDs `.` and `..` cannot be addressed in a URL path, because the URL parser removes dot
  segments.
- Some numbers re-encode differently in PHP. `1e21` becomes `1.0e+21`, and integers past int64
  come out in exponent form. The value keeps its meaning and the byte count differs by a few
  bytes. The server's measure is authoritative (STATE-008), and the viewer already handles a
  store refusing a write it admitted.
- A string holding a lone UTF-16 surrogate is refused as `payload`. `JSON.stringify` writes it
  as an escape and PHP's decoder rejects it.
- The operator page has no access control and no view across learners.

## Containers

`unit-review` puts one first-party container around three children: an MCQ, the third-party
`webnubs-estimate` nub and a short answer. The nub is the point. It has no imports and knows nothing
about the container, and it runs inside one as an ordinary child.

### What the host forwards

A container's structure lives on its envelope entry, not in its config (02-content-envelope.md
§11, ENVELOPE-031..035). There are exactly four keys: `slots`, `aggregationPolicy`,
`unattemptedChildPolicy` and `gates`. `ViewerConfiguration` copies each one per key, verbatim,
only when the stored entry has it, checked with `array_key_exists`:

- a present `null` stays `null`;
- `slots: []` reaches the page as `[]`, and an absent `slots` stays absent. A container with
  no children and an entry that is not a container are different facts;
- a leaf entry gains none of the four.

The values arrive value-exact through `AsContentWidgets`, which decodes in object mode.
`ContainerPageTest` holds all of this.

The container's own config is `{}`. Its form schema declares no properties and
`additionalProperties: false`, so the seeder writes `new \stdClass`: a PHP `[]` would be stored
as a JSON array and fail that schema.

### What is validated, and by whom

**Composition writes are checked on the server.** Every write from the composition page is
checked whole before it is stored: §11's shapes, ENVELOPE-032's label, both policy sets, and,
through node, content-validate's cross-entry pass and the viewer's own gate grammar (see
Composing content). So content composed in this host cannot carry a dangling or doubly claimed
child, a slot with no label, or a gate the viewer would refuse.

**The runtime path still validates nothing.** Content that reaches `widgets` any other way (the
seeder, a hand edit, the conformance tier's adapters) is rendered as stored; there is no
ENVELOPE-004 check on the render path (F-56). For that content, the reference viewer refuses bad
structure at the
container's own place, shows the learner "Part of this activity could not be shown.", mounts
the other entries flat, and writes an operator message naming the identifiers to the console.
The status line then reads `mounted 3 of 4 widget(s)` with `data-ok="false"`. The viewer
refuses:

- five structural faults: a slot naming a child no entry carries (`dangling-slot`), one child
  claimed twice, including twice by the same container (`double-claim`), a container claiming
  itself (`self-claim`), a container claiming a container (`container-claims-container`), and
  a repeated `slotId` (`duplicate-slot-id`);
- a policy that is absent or outside its closed set, and `weighted`, which it refuses at
  declaration because nothing authors weights;
- any gate outside the grammar (`slotId`, `observedSlotId`, `aspect` one of `attempted`,
  `responded`, `complete`, and `equals`).

Nothing on the runtime path checks widgetId uniqueness (the first entry wins) or that a slot
has a label (the container falls back to its ordinal step copy). The composition page checks both
before it writes.

The host's own 503 is for two things, and a child's entry counts for both. An uninstalled
module gets a plain-text 503 naming `grout:install`. A widget entry whose `configVersion` is not
its module's installed form schema's gets a plain-text 503 naming MIGRATE-035 (see Authoring
inputs).

### What the host does not get

- **The container stores nothing and emits nothing.** Its capabilities are `announce` only.
  Each child's state is stored under the child's own widgetId, and its events are attributed to
  it, through the ordinary adapter. The container has no state row.
- **The aggregate never reaches the host.** The viewer computes it in the learner's browser
  and hands it only to the container element. No adapter member receives it, so the operator
  page cannot show it and says so.
- **A gated step re-locks after a reload.** Gate aspects are derived only from events this
  page has seen. After a reload the estimate shows its restored answer, but the `reflect` step
  is locked again until the estimate is checked again.
- **A locked step stays interactive.** The viewer pushes availability to each child as an
  `available` property, but no sample widget reads it. The container shows the word "Locked"
  in its status line, and the short answer on the locked step still accepts typing.

### Installing the sample widgets

These are this repository's own widgets, so no publisher manifest is committed for them. Trust
each distribution on first install from its package root, export a per-path manifest, and verify
a reinstall against it:

```sh
php artisan grout:install ../../widgets/container --trust-on-first-install \
  --module=dist/webnubs-widget-container.js --elements=dist/custom-elements.json --schema=form-schema.json --i18n=authoring
mkdir -p storage/app/grout/manifests   # storage/app is gitignored
php artisan grout:manifest widgets/webnubs-widget-container.js > storage/app/grout/manifests/container.json
php artisan grout:install ../../widgets/container --manifest=storage/app/grout/manifests/container.json  # every row prints "verified"
```

Repeat for `flashcard`, `mcq`, `ordering`, `rating` and `short-answer`. The page verifies every
module's bytes against its recorded integrity at load time, whichever way it was installed.

### Widgets from the nub kit

Three of the repository's widgets, `fill-blanks`, `matching` and `true-false`, were generated by
`packages/nub-kit`. Each
installs with one command from the repository root, which builds it, runs the three commands
above against its whole distribution, and requires every row of the reinstall to print
`verified`:

```sh
pnpm --filter @webnubs/widget-true-false grout:install
```

A kit nub ships a form schema, so a composed copy of it is authorable through `/author`, which a
composed webnubs-estimate is not (F-59). The kit, its checks and the limit of the verified reinstall
are described in [`packages/nub-kit/README.md`](../../packages/nub-kit/README.md).

### The two seeded pages

- **`unit-review`**, "Unit review": the container `unit-review-steps` (`mean`,
  `count-as-zero`) with slots `check` (MCQ), `estimate` (webnubs-estimate) and `reflect` (short
  answer), in that order. One gate: `reflect` is available when `estimate`'s `responded`
  equals `true`. Expected status: `mounted 4 of 4 widget(s)`. The count includes the children.
- **`widget-gallery`**, "Widget gallery": six top-level leaves, in order flashcard, ordering,
  rating, short-answer, mcq and webnubs-estimate. Expected status: `mounted 6 of 6 widget(s)`.

`photosynthesis-demo` (`mounted 1 of 1`) and `estimation-demo` (`mounted 2 of 2`) are unchanged.

- **`true-false-demo`**, "True or false check": one webnubs-true-false, `boiling-point-statement`,
  seeded by its own `TrueFalseDemoSeeder`. Its config is the nub's `demoConfig`, byte for byte.
  Expected status: `mounted 1 of 1 widget(s)`. The seeder touches only its own row, so it can be
  run on its own against a database that already holds content. Run it that way, and never
  re-run `DemoContentSeeder` on a live database, whose `updateOrCreate` rewrites every demo row:

  ```sh
  php artisan db:seed --class=TrueFalseDemoSeeder
  ```

### Config validation

`SeededConfigSchemaTest` validates every seeded config against its widget's own
`form-schema.json` and checks that the `configVersion`s match. It runs `node` on
`packages/content-validate/src/index.js` by path from the workspace. That package wraps
`@cfworker/json-schema` 4.1.1 and is the workspace's own render-time verdict, the one FORM-026
requires the studio and viewer to share. It fixes the dialect to 2020-12 and ignores the
schemas' `x-grout` and top-level `configVersion` annotations, which Ajv's strict mode would
reject. No Composer dependency is added. Two negative controls prove the check is not vacuous.

`widgets/webnubs-estimate.js` is the one exemption. The nub ships no form schema, which FORM-001
allows: it obliges one only of a distribution that offers an editor.

A kit-built widget, `widgets/webnubs-widget-<name>.js`, is checked against its
`widgets/<name>/form-schema.json` like any other. A third negative control, an empty webnubs-true-false statement, proves
F-49's `minLength` holds.

## Frame mode

`GROUT_ISOLATION=frame` runs the whole content page in one sandboxed iframe: the plan's trust tier
2, at page level. The default, `inline`, is unchanged. Any other value fails every request.

- `/content/{id}` becomes a thin outer page. It carries no import map and runs no viewer. It loads
  `grout-embed.js` (built by `grout:runtime` into the runtime build, one file with no imports) and
  mounts the frame with it, exactly as a third party's page would.
- `/content/{id}/frame` is the frame document, and it 404s in `inline` mode. It is served with
  `sandbox allow-scripts` as a CSP directive as well as an iframe attribute, and with the host
  origin written out (from `APP_URL`) rather than `'self'`. Its origin is opaque: no cookies, no
  storage, no reach into the outer page. It carries the same import map as the page, plus
  `grout-host/port-adapter`, and never the bearer token.
- The frame says hello to its parent. The embedder answers only its own iframe's hello, with one
  `MessageChannel` port. Over that port the frame's viewer reads and writes state and sends events
  and reports, which the embedder makes with the bearer token. The port also carries
  announcements, which are written into one live region in the outer document; heights, which size
  the iframe, and stop being followed after 20 changes in a second until the height has been still
  for a second; and focus pushed in.

**Deployment requirement: CORS on `/grout/`.** An opaque-origin document's module loads and
fetches carry `Origin: null`, so every static file under `/grout/` needs
`Access-Control-Allow-Origin: *`. They are public, immutable and never credentialed. Herd's nginx
serves them before Laravel, so the header goes in the site's nginx config:

```nginx
location /grout/ {
    add_header Access-Control-Allow-Origin * always;
    try_files $uri /index.php?$query_string;
}
```

Herd and Valet rewrite every request to Valet's `server.php`, which serves a static file through
an internal `X-Accel-Redirect` location, so a `location /grout/` block never matches there. On
Herd the header goes inside the site's internal location (the `location /<uuid>/ { internal; ... }`
block in the 443 server of `~/Library/Application Support/Herd/config/valet/Nginx/<site>`), then
`herd restart`. Check with `curl -sI https://<site>/grout/boot.js | grep -i access-control`.

Without it the frame boots nothing, and the browser console names the CORS refusal.

**What does not work in a frame.** A widget that touches `document.cookie`, Web Storage, IndexedDB
or the Cache API gets a `SecurityError`: that is the sandbox doing its job, and `STATE-021` forbids a
widget all four in any case. The host conformance tier grades `inline` mode only; it cannot see
inside the frame.

**The wrapper's edges.** `mountGroutFrame` throws a `TypeError` when the frame URL or any endpoint
is not on `hostOrigin`, since the bearer token goes wherever the endpoints point. Its `ready`
rejects, naming why, when the frame speaks an unsupported version or is destroyed before it says
hello. A frame that reloads itself says hello again and is handed a fresh port.

## Integrity (INTEGRITY-004)

Every module a content page loads from grout-host carries SHA-384 integrity, computed from the bytes
on disk when the page renders, from one runtime build per render:

- the import map of the content page, the author page and the frame document: an `integrity`
  object keyed by each mapped URL (the runtime modules, `viewer.js`, `grout-host/adapter`, and in
  the frame `grout-host/port-adapter`), and by every other module file of the build, because the
  mapped modules import their shared chunks (`shared-*.js`) by relative URL and a URL with no key
  of its own loads unchecked;
- the module script tags: `boot.js`, `frame-boot.js`, `embed-page.js`;
- the frame-mode outer page's one-entry map, which pins `grout-embed`. A third party embedding a
  grout-host page pins `grout-embed.js` the same way, or with `<script type="module" integrity>`.

Widget modules are not in the map: the viewer fetches their bytes, checks them against the install
record, and imports what it verified, which is stricter. A runtime file missing from the active
build gets no entry and a log line rather than a failed page; the browser's own failed load is the
loud signal.

**This is defense in depth, not the guarantee.** Import-map integrity is enforced in Chrome 127+,
Safari 18.4+ and Firefox 138+; an older browser ignores the key silently and loads the module
anyway. The guarantee is install-time verification and the viewer's digest check. The frame-mode
end-to-end test proves enforcement where it exists: its router serves a tampered `lit.js`, a
tampered shared chunk, a tampered `adapter.js` and a tampered `grout-embed.js`, and in all three
engines the page refuses each one and says so in its status line rather than hanging at
"booting…". That is why each boot script imports its modules inside its `try`.

## Conformance

grout-host is graded by the conformance suite's host tier, `packages/conformance/bin/host-cli.js`.
The graded table, the findings and the webnubs-estimate figures beside it are in
[`conformance/RESULTS.md`](conformance/RESULTS.md).

**The gate.** `grout.conformance.enabled` (`GROUT_CONFORMANCE_ENABLED`, default on only when
`APP_ENV` is `local`) is gated exactly as authoring is. Unless it is strictly `true`,
`ContentInstance`'s global scope hides every row marked `conformance`, so its content page,
operator page, state, events and incidents all answer 404, and every `grout:conformance:*` command
and the seeder refuse with a non-zero exit. The content index never lists conformance content,
whatever the flag says.

**The probe and its pages.** `conformance/grout-host-probe.js` is the suite's probe, byte for byte
(`ConformanceContentTest` compares it with the fixture). It is installed like any widget: trust on
first install, then a verified reinstall from the committed `conformance/manifest.json`. The tier
asks for `https://grout-host.test/content/grout-conformance-{case}`, the real content route and
layout. `ConformanceContentSeeder` makes the four instances (`channel`, `state-budget`,
`state-keying-a`, `state-keying-b`), each mounting the probe with its case in `config`. The two
keying instances mount the same widgetId. Every run of the seeder also deletes the learner state,
events and incidents of those four instances, and of nothing else, so run it before each tier run.

```sh
# From apps/php-host
php artisan grout:install conformance --trust-on-first-install --module=grout-host-probe.js
php artisan grout:install conformance --manifest=conformance/manifest.json
php artisan db:seed --class=ConformanceContentSeeder

# From the repository root: the descriptor's commands are relative to it
node packages/conformance/bin/host-cli.js run apps/php-host/conformance/grout-host.json \
  --engine chromium --engine firefox --engine webkit --json <out.json>
```

**The descriptor** is `conformance/grout-host.json`. Its commands are
`["php", "apps/php-host/artisan", "grout:conformance:<name>"]`. The tier spawns them in its own
working directory and resolves nothing against the descriptor's path, so a run is made from the
repository root.

**The adapters** are Artisan commands under `app/Console/Commands/Conformance/`. `AdapterCommand`
holds the contract once: the gate, an 8 MiB stdin cap, object-mode decoding, the answer alone on
stdout, and a non-zero exit for anything that is not an answer. Each adapter translates the
tier's request and calls the service the real route or command calls:

| Command | Calls |
|---|---|
| `grout:conformance:install` | `ModuleInstaller`, as `grout:install` does, against scratch roots under `storage/app/grout/conformance-scratch/` inside a rolled-back transaction. It re-encodes the suite's base64 digests to this host's hex and changes nothing else. |
| `grout:conformance:operator-log` | `StateStore::attemptSummary`, the operator page's data source, for each learner with an incident on conformance content. |
| `grout:conformance:migrate` | `MigrationRunner`: the editor's `resolveBundle` and `openEntry`, in node, `data:text/javascript` records only, under `--permission` with reads narrowed to the script and `@webnubs/editor`'s built `dist/`. |
| `grout:conformance:authoring` | `MigrationRunner` and `ContentCheck` for open, `ContentCheck` for needs-attention, and `EntryPublisher` (the save `AuthorController::update` delegates to) for publish, on a transient conformance row that is rolled back. |
| `grout:conformance:render` | `ViewerConfiguration::for`, the content page's render path, over a transient install row whose `config_version` is the `FormSchemaGate` verdict. `ConfigVersionMismatch` is the refusal. |

No `validateEnvelope` command is declared: grout-host has no envelope validation for one to call
(RESULTS.md, F-56).

## Tests

`php artisan test` runs 435 tests, covering: each INTEGRITY requirement, fail-closed on a mismatch
partway through a set, path traversal, the manifest round-trip, the per-path export verifying a
single-module reinstall while the whole record is still refused for it, the `webnubs-estimate`
publisher manifest's drift guard, the verified install of that nub, the import-map nonce matching
the CSP header, author content being unable to close the `<script>` element, the
`GROUT_WORKSPACE` default being the repository root, and the estimation page naming both the
MCQ and the `webnubs-estimate` nub with their installed integrities.

The immutable-URL tests cover: installs landing in digest directories and never at the logical
path, an identical reinstall leaving the file's mtime unchanged, new bytes getting a new served
path while the old file stays byte-identical, a refusal when a digest path holds other bytes, a
refusal partway through a set removing only what that run created, the backfill adopting only
files that match their recorded integrity, the page refusing a served path it cannot derive,
the tree digest's order independence and framing, a symlink refused in a build, publishing
moving a build and recording it, an identical publish touching nothing, an existing build never
replaced, every malformed `runtime.json` giving 503, `?v=` equal to each host asset's digest,
every script URL on the page being immutable or versioned, `boot.js` having no relative import,
nothing appearing under `public/` while a build runs or an install stages (a stand-in `node`
lists `public/` mid-build),
and `grout:runtime` run for real twice in one place and once in another giving one build id. That
last test skips, saying why, when `node` or the workspace's `node_modules` is missing.

The config tests cover `{}`, `{"0":"z"}`, nested empty objects and `[]` reaching the page
unchanged, through raw JSON and through the model, and an update from `[]` to `{}` persisting.

The persistence tests cover: the state round trip and `found:false`, `{}` and `{"0":"z"}` and
multibyte and U+2028 surviving byte-exact, the whole-attempt `budget` refusal leaving the stored
value unchanged with an incident, the exact-capacity boundary, bytes rather than characters,
driver-independent measurement, a failed save committing nothing and answering 5xx with a
`transport` incident, the STATE-010 floor, the pre-decode ceiling, `payload` refusals, 404s for
unknown content and widgets, learner isolation across sessions, learner fields in the request
being ignored, the learner key being random, stable, not the session ID and never sent to the
client, a bearer token on every request (`BearerApiTest`: 401 without one or with only a session,
403 for another content, no CSRF and no cross-site refusal), a widget ID with a slash, events stored as received and
attributed, discards recorded with a forced kind, a browser-refused budget write accepted only in
its one narrow shape and marked client-reported, the operator page's totals, 50-event limit,
isolation and escaping, and `StateFramingPinTest` running `adapter.js` in `node` against
`AttemptRecord`.

The container tests cover: `ContainerPageTest` holds the four §11 keys reaching the page
value-exact, leaves carrying none of them, `[]` versus absent, a present `null`, dangling and
duplicate slots forwarded unchanged with a 200, a slot label unable to close the `<script>`
element, every module's installed integrity, and an uninstalled child giving a plain-text 503.
`SeededConfigSchemaTest` holds every seeded config valid against its widget's form schema (see
Containers). `WidgetGalleryPageTest` holds the gallery's six leaves in order with their
installed integrities, and the seeder being idempotent. `OperatorContainerTest` holds the
children's state listed under their own ids with no row for the container, the Containers
section's slots, stored bytes, policies, gates and no-aggregate sentence, escaping of every
author value, and malformed slot members shown as absent rather than a 500.

The authoring-input tests use temp roots and real `node`. `FormSchemaGateTest` holds the
FORM-004, 005, 019, 020 and 041 refusals, each naming the file, the rule and the pointer. It also
holds `format: email` passing, two schemas in one install, and the gate failing closed when it
cannot run, times out or answers malformed. A module-only install succeeds with no verifier.
`DistributionInstallTest` holds:

- every role stored by its canonical name and recorded;
- a catalog mismatch refusing a two-module install;
- the FORM-028 catalog check;
- the tag set derived, refused for a bad name, `[]` and null;
- the migrations entry stored privately, with the page reading no file row and emitting no trace
  of it;
- the path and locale matrices, including symlink escapes;
- duplicate roles, the 1 MiB cap and no-overwrite;
- the trust-on-first-install flags and the export round trip.

`SampleDistributionInstallTest` installs all six real sample distributions by the flags and
round-trips each verified. `ConfigVersionPageTest` holds the manifest's `configVersion` and the
MIGRATE-035 503, including a container child's mismatch. It also holds that a module with no
installed schema is never refused.

The author-page tests use temp roots, a temp studio build and the real sample distributions.
`AuthorPageTest` holds the gate and its default, the page's CSP and single module script, the data
block, files served only by row identity (traversal, a wrong digest, an unknown role and the
element manifest all 404), tampered bytes never served, a publish, the MIGRATE-037 refusal, the
preview block, a container's children, links only when enabled, and one locale. `AuthorSaveTest`
holds CSRF, malformed and oversized bodies, needs-attention before validation, `{}` preserved,
other entries byte-identical, a fault after the UPDATE leaving both members old, exactly one
UPDATE, and tampered schema bytes. `ContentCheckTest` runs the node check for real and proves it
fails closed with stand-in scripts. `NodeBinaryTest` holds the node resolution order (GROUT_NODE,
then the record, then PATH), the record written once, and a recorded node that has gone failing
closed with the choice named. `StudioBuildTest` runs `grout:studio` twice in one place and
once in another for one id, and checks that `@webnubs/viewer` survives as a bare specifier; it
skips, saying why, without `node`, the workspace's `node_modules` or the harness's `vite`.
`DistributionInstallTest` also holds MIGRATE-011 with authoring on.

The conformance tests are under `tests/Feature/Grout/Conformance/`. `ConformanceContentTest`
holds the gate (false and the string `"true"` both 404 on every route touching a probe instance),
the index never listing one, real content unchanged under either flag, the seeder's four
instances and its reset touching only them, and the probe and manifest matching the suite's
fixture. Each adapter's test holds its answers on both outcomes, a non-zero exit on input that is
not a JSON object, and a container-bound spy or stand-in script proving it calls the host's
service. `InstallAdapterTest` also holds that nothing reaches the install record or a real tree,
and `MigrateAdapterTest` that a records module cannot write a file. `AuthorSaveTest` holds that a
save goes through the container's `EntryPublisher`.

The composition tests use the author page's temp world and real node checks.
`CompositionTest` holds create (the fresh id, collisions, title rules), add (`{}`, the installed
or floor `configVersion`, legible ids), publish (byte-identical, a no-op without a draft, and the
MIGRATE-044, MIGRATE-035 and FORM-026 refusals naming each entry and its editor), the whole-list
check refusing a duplicate id, a dangling slot and an `order` key, the structure check failing
closed with stand-in scripts and a timeout, the probe and uninstalled modules, a fault after the
UPDATE leaving both columns unchanged, the gate, CSRF, malformed and oversized bodies, conformance
content, the pages' CSP and one module script, a hostile title escaped, the draft column named
only by the model and the composer, a seeded page byte-identical while its content has a draft,
and `compose.js` holding no HTML-string sink. `CompositionOperationsTest` holds move, duplicate
(deep copy, containers copying no structure), rename (slot references rewritten; taken,
positional, unaddressable, invisible and retired ids refused), remove (slotted children and
non-empty containers refused), discard, copy, unknown widgets 404ing, every learner, event and
incident row byte-identical across all of them with the operator page marking a removed widget's
row, atomicity, the gate and CSRF, and the page's controls. `AuthorDraftTest` holds part 2 on the
working copy. `CompositionContainerTest` holds adding a container (both policies, `weighted`,
manifest-inferred capability), every §11 and ENVELOPE-032 refusal with nothing written, slot ids
kept and minted, the editor page and its escaping, the content page's compose link, and the seeded
container republishing byte-identically.

`TrueFalseNubTest` holds a kit-built nub end to end, with webnubs-true-false's real form schema and
catalog attached from `widgets/true-false`: added with `{}`, publish refused by MIGRATE-044 at
exactly `/answer` and `/statement` with each editor named, the author page serving the nub's own
schema and catalog bytes, an empty statement refused, the demo config saved into the draft and
published, and the content page carrying it. It also holds `TrueFalseDemoSeeder` creating only
its own row, idempotently, with every other row byte-identical, its config equal to the nub's
`demoConfig` (read from `test/distribution.test.mjs` and evaluated by node), the seeded page
rendering the entry, and `DatabaseSeeder` calling it after `DemoContentSeeder`.

The adapter and the author page's plain modules have their own suites, run from this directory:

```sh
node --test tests/js/adapter.test.mjs
node --test tests/js/adapter-bearer.test.mjs
node --test tests/js/port.test.mjs
node --test tests/js/embed-build.test.mjs
node --test tests/js/studio.test.mjs
```

`grout-embed.js` runs in Chromium, Firefox and WebKit against fixture pages and fake endpoints
(the handshake, the version refusal, bearer and one refresh, one region for two frames, height and
its runaway guard, focus, destroy), and frame mode runs end to end in all three against a scratch
copy of the database (`GROUT_ISOLATION=frame`, a 5-second token, `tests/js/support/cors-router.php`):

```sh
node --test tests/js/embed.browser.mjs
node --test tests/js/frame-mode.browser.mjs
```

The author page runs end to end in headless Chromium against a **scratch copy** of the database:
the live file is copied read-only (`sqlite3 "file:...?mode=ro&immutable=1" ".backup ..."`) into
`GROUT_SCRATCH_DIR` (default: the OS temp directory) and served by `php -S 127.0.0.1` from this
tree, and the test refuses any other host. It needs `grout:runtime`, `grout:studio` and the MCQ
installed with its form schema. It covers publishing an edited stem, the client refusal, a
server refusal, the preview, a synthetic migration chain, CSP (with a probe proving the
collector fires) and axe:

```sh
node --test tests/js/author-page.browser.mjs
```

It also covers the Theme section: a value previewed live and kept across a field edit, then
published; the host's value shown as the starting point and in the preview; and, with author
theming off, no section and a publish that keeps the stored theme. Its case H needs fill-blanks
installed as a distribution too, as the samples are.

The Widgets page runs the same way (`tests/js/widgets-page.browser.mjs`, same prerequisites): a
saved host value and switch reach the content page's viewer and the learner's widget; every label
points at its own input across widgets that share token names; no CSP violation; axe finds
nothing.

```sh
node --test tests/js/widgets-page.browser.mjs
```

The composition pages run the same way, against a scratch copy that the test migrates itself
(`php artisan migrate --force` with `DB_DATABASE` pointed at the copy, asserting the live file's
migration table is unchanged). It needs `grout:runtime`, `grout:studio`, the six sample
distributions and webnubs-estimate installed. It covers creating content and publishing an
webnubs-estimate that mounts; reordering, duplicating and removing from the keyboard with focus
checked after each, a refused rename, a refused publish and a transport fault each shown in a
focused summary; and the brief's whole flow (two leaves, reorder, duplicate, a container with two
labelled slots and a gate, both MCQs configured through the author page's save, Publish) ending in
`mounted 4 of 4 widget(s)`, with axe clean on the composition page and the container editor and no
CSP violation on any page:

```sh
node --test tests/js/compose-page.browser.mjs
```

Concurrency needs a running host and real parallel requests, so it is a script rather than a
PHPUnit test: `tests/concurrency/burst.sh` (see Concurrency above).

## What this does not do

- **No authentication.** Learners are anonymous, one per browser session.
- **No authentication on the author pages.** The author page and the composition pages exist
  only where authoring is enabled, and say they are unauthenticated and local. There is no
  multi-author concurrency (the last write wins), no import or export, no asset picking and no
  delete-content operation (see Composing content).
- **`grout:runtime` and `grout:studio` need the workspace.** `GROUT_WORKSPACE` defaults to the repository root,
  two directories up. The runtime itself is prebuilt (`@webnubs/host-runtime`), so a real deployment
  points `GROUT_HOST_RUNTIME` at the installed package; only `grout-embed.js` and the studio still
  build here.
- **No envelope validation (ENVELOPE-004).** Nothing validates an envelope against the
  content-envelope schema, and the render path emits a fixed key set per entry. The published
  schema rejects the `{origin, path, integrity}` module form this host renders, so a check cannot
  be added until that is settled (conformance/RESULTS.md, F-56 and F-53).
- **No `grout:prune`.** Old widget digests and old runtime builds stay on disk (see Immutable URLs).
- **The author page's `studio.js` and `compose.js` carry no integrity.** Integrity covers what a
  learner's page loads (see Integrity); the authoring surface is not yet in it.
