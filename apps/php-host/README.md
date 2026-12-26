# A Grout host in Laravel — head start

A Laravel 13 app that installs widget modules with install-time verification and serves them
through the WebNubs viewer. The learner side (the pages' player, the state, events, incidents and
token endpoints, the runtime and player installs) is `webnubs/laravel`'s learner delivery; this app
binds three seams to it and adds authoring and an operator page on top. Verified end to end on 2026-09-22: one MCQ rendered, Markdown
parsed, `mounted 1 of 1`.

**This is scaffolding, not a reference.** It was written with Claude, as scaffolding for
exercising the protocol from a server-rendered host, and it is deliberately not a model of how a
host should integrate Grout. It is committed at `apps/php-host` but is not a pnpm workspace
member and is excluded from the repo's JS tooling. Don't treat anything here as guidance.

## Run it

```sh
composer install && php artisan migrate --seed
php artisan webnubs:runtime ../../packages/host-runtime/dist   # the viewer's runtime; pnpm --filter @webnubs/host-runtime build first
php artisan webnubs:player ../../packages/player/dist          # the page glue; pnpm --filter @webnubs/player build first
php artisan grout:studio                                   # the author page's build; needs Node + the workspace
for w in container flashcard mcq ordering rating short-answer; do  # each sample's whole distribution, from its package root (its grout.json names the files)
  php artisan webnubs:install ../../widgets/$w --trust-on-first-install
done
php artisan webnubs:install nubs/webnubs-estimate --manifest=nubs/webnubs-estimate/manifest.json  # module-only, verified against the manifest the nub ships
(cd ../.. && pnpm --filter @webnubs/widget-true-false webnubs:install)   # a widget from the nub kit: build, install, verified reinstall (packages/nub-kit/README.md)
mkdir -p storage/app/grout/manifests                        # gitignored
for w in container flashcard mcq ordering rating short-answer; do
  php artisan webnubs:manifest widgets/webnubs-widget-$w.js > storage/app/grout/manifests/$w.json
  php artisan webnubs:install ../../widgets/$w --manifest=storage/app/grout/manifests/$w.json  # every row prints "verified"
done
php artisan serve
```

The sample widgets are built by the workspace (`pnpm build`); their `dist/` directories are
gitignored build outputs. A sample installs as a whole distribution: its module, element
manifest, form schema and `en` catalog (see Authoring inputs). The form schema is checked in PHP,
by `webnubs/laravel`, so installing needs no node.

Then open `http://localhost:8000/`. Use **localhost, not a LAN IP**: the viewer digests bytes
with SubtleCrypto, which only works in a secure context.

**Learner state from before the move to `webnubs/laravel`'s delivery is not carried over.** Its tables are the package's now (`webnubs_learner_states` and friends, keyed by content public id), so a host with old state runs `php artisan migrate:fresh --seed` and reinstalls.

After pulling a change that adds tables or columns, run `php artisan migrate` again. The
persistence tables arrived that way, and so did the widget registry's tables
(`webnubs_installed_modules` and `webnubs_installed_module_files`, from `webnubs/laravel`'s own
migration; see Authoring inputs), and the author page's
working copy (migration `2026_09_28_000003`: a nullable `content_instances.draft_widgets`, and
`2026_12_18_000001`: nullable `metadata` and `draft_metadata`; see The author page). Then run
`php artisan webnubs:runtime` and `php artisan webnubs:player` once each (see Run it), or every
page answers 503 until you do, and `php artisan grout:studio` once, or the author page answers 503
until you do. Both prebuilt sets also install from the tarballs `pnpm pack` makes, with
`--archive=<file> --integrity=<value>`, so a server needs no Node and no workspace for either.

## Immutable URLs

Every script URL this host emits either never changes its bytes or carries the digest of its
bytes. A browser or a cache that keeps a URL forever is then never wrong about it.

| URL | What it serves | Changes |
|---|---|---|
| `/grout/widgets/<hex16>/<file>.js` | An installed widget module | Never. New bytes get a new directory |
| `/grout/runtime/<build>/<file>.js` | A host-provided runtime module, a shared chunk, or `viewer.js` (`webnubs:runtime`) | Never. A new build gets a new directory |
| `/grout/player/<build>/<file>.js` | The player: `boot.js`, `frame-boot.js`, the adapters, `grout-embed.js` (`webnubs:player`) | Never. A new build gets a new directory |
| `/grout/studio/<build>/studio.js`, `studio.css` | The author page's Vue entry (`grout:studio`) | Never. A new build gets a new directory |
| `/author/files/<module>/<role>/<locale>/<hex16>` | An installed form schema, catalog or migrations entry, for the author page only | Never. The digest is the stored file's |
| `/grout/author-index.js?v=<hex16>` | The author content list's script, which ships with this app | Only the query, when the file's bytes change |

**How the names are computed.**

- A widget's `<hex16>` is the first 16 hex characters of the sha256 of its bytes. It is always
  sha256, whatever algorithm the manifest pins.
- A runtime or player `<build>` is the first 16 hex of one sha256 over the whole output set. Files are fed
  in `strcmp` order of their relative path, each as `<path> NUL <byte length> NUL <bytes>`. The
  lengths and NULs make the input unambiguous, so two different sets cannot hash the same input.
- A host asset's `v` is the first 16 hex of the sha256 of the file, computed per request by
  `HostAsset` (today only `author-index.js`).

**`runtime.json` and `player.json`.** `webnubs:runtime <dir>` and `webnubs:player <dir>` (or
`--archive=<tarball> --integrity=<value>`, for a server with no workspace) verify a prebuilt set
against its own manifest: every listed file's sha384, no unlisted `.js` file, and the tree digest
over the whole set (source maps included) against `build`. The player must read this host's data
format and both sets must be supplied what they need. Only then are the files placed, write-once,
at `public/grout/<runtime|player>/<build>/` on the `grout_public` disk, and the set made the active
one in `webnubs_prebuilt_sets`. The import map is built from the active sets' own manifests. With
no runtime or no player installed every page answers 503 naming the command. Reinstalling an
identical set prints `unchanged` and rewrites nothing, and a refused set leaves the active one as
it was.

**`path` and `served_path`.** `webnubs_installed_modules.path` is the logical path,
`widgets/webnubs-estimate.js`. It is what an author sees, and what the seeded demo content still
names a module by (the older form, read as the current version of that path). Content the author
page saves names its module by hash instead, as `{url, integrity}`, so reinstalling at another path
or updating a widget does not change what saved content renders: an update adds a version and the
old one stays installed. `served_path`, `widgets/1fe97789b67ba0e0/webnubs-estimate.js`, is derived from the logical path
and the bytes. The page emits a served path only when it has exactly that shape, and otherwise refuses that
placement naming `webnubs:install`.

**`webnubs:install` never overwrites.** Reinstalling identical bytes changes nothing on disk, not
even a file's mtime. Different bytes already at a digest path are refused, and nothing is
recorded. Bytes are copied to a temp name under `storage/app/grout/install-incoming/`, hashed
again, and hard-linked into place, and a hard link never replaces an existing name. A failed
install removes only the files it created.

**Staging stays outside the web root.** Herd's nginx serves dot-directories, so anything staged
under `public/` is fetchable by URL, including a partial build. The install commands therefore
stage under `storage/`. A rename is atomic and a hard link possible only within one filesystem, so
both commands check that `storage/` and `public/` share a device and refuse with a clear message
if they do not.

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

**`boot.js` imports bare specifiers.** The player's boot script imports `@webnubs/viewer` and
`@webnubs/player/adapter` (and, in a frame, `@webnubs/player/port-adapter`), and all of them are in
the nonced import map, pointing into the active runtime's and player's build folders. The map is
then the one place a URL is chosen. A relative import would resolve against `boot.js`'s own URL.
The keys are bare, so they cannot match the viewer's `blob:` widget imports.

## The install record is not a publisher manifest

With no arguments, `webnubs:manifest` prints this host's install record: every installed module.
That verifies a reinstall only from a directory holding all of them. `webnubs:install` refuses any
other directory, names the first missing file, and installs nothing. That refusal is the
installer working: a manifest naming a module that is not there must be refused.

To reinstall one distribution, verify it against a manifest naming only its modules. That is
either the publisher's, as `nubs/webnubs-estimate/manifest.json`, or a per-path export of what the
first install recorded:

```sh
php artisan webnubs:manifest widgets/webnubs-widget-mcq.js > manifest.json
php artisan webnubs:install ../../widgets/mcq --manifest=manifest.json
```

The export is a listed manifest: each entry has the shape of a widget's `grout.json`, with every
file given as `{path, integrity}` (INTEGRITY-013). The paths are relative to the directory the
module was installed from, so reinstall from that same directory.

Naming a path that is not installed is an error: it goes to stderr, and nothing is printed on
stdout.

The manifest shape and this distinction belong to this host, not to the specification (F-03).

## Authoring inputs

A module installs as a widget **distribution**: the module plus the files an authoring surface
reads. Each of them is hash-verified before anything is placed, checked, stored privately and
recorded. The author page reads them, served only to it (see The author page).

**The descriptor and the listed manifest.** A widget distribution names its files in a
`grout.json` descriptor, and `webnubs:install --manifest` takes a listed manifest of the same
shape with each path given as `{path, integrity}`. Both are `webnubs/laravel`'s formats
(MODULE-033 to MODULE-036, INTEGRITY-013 and INTEGRITY-014), not this host's.

```json
{ "modules": [ {
    "descriptorVersion": 1, "name": "@webnubs/widget-mcq", "title": "Multiple choice question",
    "module": { "path": "dist/webnubs-widget-mcq.js", "integrity": "sha256-…" },
    "elementManifest": { "path": "custom-elements.json", "integrity": "sha256-…" },
    "formSchema": { "path": "form-schema.json", "integrity": "sha256-…" },
    "catalogs": { "en": { "path": "authoring/en.json", "integrity": "sha256-…" } },
    "externals": []
  } ] }
```

- `module` is the module's path inside the folder. Its basename is the logical name
  (`widgets/<basename>`).
- A module has at most one element manifest, form schema and migrations entry, and one catalog
  per locale, because the descriptor has one member for each.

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

**Paths.** Every path, a file's `path` and the module's alike, goes through one resolver.
Each segment must match `^[A-Za-z0-9][A-Za-z0-9._-]*$`, so `.`, `..`, empty and dot-leading
segments never resolve. A NUL, a backslash or a leading `/` is refused. So are a file without the
role's extension (`.js` for a module or migrations, `.json` otherwise), a symlink, and anything
whose real path leaves `--from`. A locale must match `^[a-z]{2,3}(-[A-Za-z0-9]{1,8})*$`. It is the
only value from a manifest that reaches a stored name. A JSON file over 1 MiB is refused before
it is hashed.

**Trust-on-first-install reads the folder's `grout.json`.** Every sample widget and nub ships one.
A folder with none is described by flags, each relative to `from`, and nothing is inferred:

| Flag | Names |
|---|---|
| `--name=`, `--title=` | The widget's name and title (both needed) |
| `--module=` | The module. Without it, the one `*.js` directly in `from` |
| `--elements=` | The element manifest |
| `--schema=` | The form schema |
| `--i18n=` | A directory. Every `*.json` directly in it is a catalog, and its basename is the locale |
| `--migrations=` | The migrations entry |

The layout flags are refused together with `--manifest`, which already lists every file, and
with a folder that has a `grout.json`. An `--i18n` directory with no `*.json` is refused. For a
sample widget, `from` is the package root, as in Run it.

**Private storage.** Files are stored under `storage/app/grout/authoring/<hex16>/<canonical
name>`, where `<hex16>` is the first 16 hex characters of the file's sha256. They are never
stored under `public/`, for three reasons:

- no URL exists for the migrations entry, so no page can reference it (MIGRATE-011);
- a controller can serve them with headers a static file here cannot get;
- they are inputs to an authoring surface that will need access control, and a public URL
  cannot be retracted.

They follow the module rules. A file is never overwritten, identical bytes change nothing, and
different bytes already at a digest path are refused. Old versions stay on disk. Each file is
recorded in `webnubs_installed_module_files` with its role, locale, integrity, stored path and source
path.

**The form schema install gate.** `FormSchemaGate` runs `webnubs/laravel`'s `FormSchemaCheck`
(`php/laravel`, required through a Composer path repository) on each schema's bytes. The rules are
the package's, held to the spec's shared cases in `spec/cases/form-schema/`. A schema is refused if
it:

- uses `pattern` or `patternProperties` anywhere (FORM-041);
- uses `$dynamicRef` or `$dynamicAnchor` (FORM-019);
- declares a `format` outside §8.1 (FORM-020);
- uses a keyword that is not JSON Schema 2020-12's or the spec's (FORM-045), an `$anchor` or a
  `$ref` that is not a same-document pointer to a subschema (FORM-048), or a keyword with no effect
  where it sits (FORM-051);
- is not a valid JSON Schema 2020-12 document (FORM-005);
- lacks an integer top-level `configVersion` of at least 1 (FORM-004).

Each problem is one line:

```
<file> of <module>: <rule> at <JSON pointer, or "(document root)">: <message>
```

A module-only install never invokes it. Neither needs node or the workspace. A catalog must be a flat key-to-string JSON object
(FORM-028), refused in the same line format.

**The custom-field tag set** (AUTHORING-004) is derived from the verified element manifest's
`custom-element-definition` exports. A widget's own class declaration with a `tagName` is not a
registration, because the host registers that element under a name of its own choosing
(MODULE-016). The set is stored in `webnubs_installed_modules.custom_field_tags`: null when no element
manifest was installed, `[]` when one was and it defines none. Every sample stores `[]`. A name
that is not a valid custom element name, or that is reserved (`font-face` and so on), is refused
with its pointer. The studio receives the set as `customFieldTags`.

**Migrations are authoring-only** (MIGRATE-009 to 011). A migrations entry is installed,
hash-verified and recorded, and no sample publishes one. The render path reads no file row:
`ViewerInputs` reads only `webnubs_installed_modules` columns.

**MIGRATE-035 is enforced by this host.** Each module installed with a form schema records its
`configVersion`, and the page's manifest entry carries it as `{title, configVersion}`. The
reference viewer accepts that number and never compares it. So the host compares every widget
entry, container children included, against its module's installed `configVersion`. On a
mismatch it refuses the whole content (ENVELOPE-005) in its own placement's status line, naming
both numbers; the rest of a page that places other content is shown.
A module installed without a form schema, such as webnubs-estimate, has no number, and that absence
is never a refusal.

**A reinstall replaces the module's file rows** with exactly what that install verified. A
module-only reinstall of a sample therefore drops its schema, catalogs and element manifest from
the record, and its `configVersion` with them. Reinstall a sample with the exported manifest.

## The author page

`/author/content/{content}` is the one page for building a content instance. It mounts the
WebNubs editor (`@webnubs/editor`, imported from its built `dist/` as any host would) on the whole
document: every widget in order, each one's config, and every container's slots, children and
grandchildren included. The editor previews it through the runtime viewer. The page saves a draft
and publishes it. There is no separate page for adding, ordering or removing widgets, and none
for one widget or one container: the editor does all of it.

`/author` is the content list in front of it. It shows every content instance (never conformance
content) with its title, how many widgets are published and whether a draft is pending, and links
to each one's author page. "New content" takes a title and a "Starts with" widget, any installed
widget that has a form schema, and Copy duplicates one row. The learner's content page links one
"Edit this content (unauthenticated, local)" link to the author page.

**It edits the authoring copy.** That is the draft when one exists
(`ContentInstance::authoringWidgets` and `authoringMetadata`), and otherwise the published
`widgets` and `metadata`. A save writes the draft only: `content_instances.draft_widgets` and
`draft_metadata`, created from the published copy on first use (null means nothing is pending).
Learners keep seeing `widgets` until Publish. Publish copies both columns across in one
transaction and clears the draft; Discard clears it. The render path, the state, event and
incident routes, the operator page and the conformance tier read `widgets` only, and
`CompositionTest` fails if anything under `app/` other than `ContentInstance` and
`ContentComposer` names `draft_widgets`.

A draft may be unfinished. A required field with no value is saved, and refused at Publish
(MIGRATE-044).

**It is on only where authoring is enabled.** `config('grout.authoring.enabled')` must be
strictly `true`. It defaults to true only when `APP_ENV` is `local`, and
`GROUT_AUTHORING_ENABLED=true|false` overrides it. Otherwise every author route (the list, the
page, its save, the widget types and its files) answers 404, and content pages carry no author
link. There is no authentication: the page says it is an unauthenticated local authoring surface,
and anyone who can reach the host can change its content through it.

**`grout:studio`.** It publishes an immutable, content-addressed build, as the runtime's are. Node runs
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
| `GET /author` | The content list, with "New content" and a Copy form per row. Its one script is `author-index.js` |
| `GET /author/content/{content}` | The author page, under the same CSP middleware as every page. 503 naming the command without a studio build |
| `PUT /author/content/{content}` | The save: `{content: {widgets, metadata?}}`. CSRF-protected, `throttle:grout` |
| `GET /author/widget-type?module=` | The editor's `loadWidget`: one widget type's installed facts. `module` is a module URL or a bare logical path |
| `POST /author/content` | `{title, module}` creates content starting with one root widget of that module; `{title, copyOf}` copies one |
| `POST /author/content/{content}/publish` | `{}`: checks the draft and makes it what learners see |
| `POST /author/content/{content}/discard` | `{}` |
| `GET /author/files/{module}/{role}/{locale}/{digest}` | An authoring file, by identity |

The JSON routes are `throttle:grout`. A widgetId never travels in a URL.

**The page.** Its CSP header is the content page's, apart from the nonce: `script-src` carries
neither `'unsafe-eval'` nor `'unsafe-inline'`. Its import map is the render path's own, nonced.
Its one module script is `grout/studio/<build>/studio.js`. It carries one inert
`<script type="application/json" id="grout-author-data">` block:

- `title`;
- `content {widgets, metadata?}`, the authoring copy as stored (`{}` stays `{}`). An entry whose
  module is stored as a bare logical path is pinned to `{url, integrity}` first, its integrity
  in the SRI spelling INTEGRITY-014 requires (`EditorModuleReference`). The editor's preview
  converts each integrity to the hex spelling the runtime viewer verifies; stored content never
  changes spelling;
- `widgetTypes [{module, name, package, container}]`, every installed widget with a form schema
  except the conformance probe, by name. `module` is the module's URL and `container` is true
  when its form schema has a slot field;
- `locale` (the app locale, which is also `<html lang>` and so the viewer's `contentLanguage`);
- `preview {origins, manifest, tokens, contentInstanceId}`, what the preview hands the viewer. It
  covers every current module, so a widget type added in the editor previews, and any older
  version an entry is pinned to. There is no MIGRATE-035 comparison: the editor is where an
  entry is migrated;
- `save {url, csrfToken}`, `publish {url}`, `widgetTypeUrl` and `contentUrl`.

The page has two buttons, Save draft and Publish content. Both ask the editor's `check()` first,
which opens no request when it refuses: it lists each problem against its field and moves focus
there. `check()` includes each widget's own `checkConfig` (LIFECYCLE-031), so a config the widget
would refuse is caught before anything is sent. Then both save the whole document. Publish then
posts to the publish route. A server refusal is listed by field label, and activating one moves
focus to its control.

**`loadWidget`.** `GET /author/widget-type?module=` answers, for the module named:

- `module {path, configVersion, customFieldTags, reference {url, integrity}}`, the install
  record's facts;
- `files {formSchema, catalog, migrations}`, same-origin digest URLs under `/author/files/`, a URL
  or null for the catalog of the active locale and for the migrations entry;
- `tokens`, the widget's theming tokens with the host's values, or null.

An unknown module, or one installed without a form schema, is a 404. The editor imports a
migrations entry itself (same origin only) and runs `@webnubs/migrate`'s chain from an entry's
`configVersion` to the installed schema's (MIGRATE-033). Field labels resolve through the widget's
catalog for the active locale, then the key verbatim (FORM-031..034; there is no override
catalog). The page does not refuse an entry at another `configVersion`; the render path does
(MIGRATE-035), and the editor is where such an entry is migrated.

**The save.** The body is exactly `{"content": {"widgets": [...], "metadata": {...}}}`, with
`metadata` optional, decoded in object mode. `ContentComposer::save` re-reads the row inside one
transaction and checks the whole document, in this order. Each refusal writes nothing.

1. The host's own rules: each entry's keys are a subset of the nine allowed ones
   (`widgetId`, `module`, `config`, `configVersion`, `slots`, `aggregationPolicy`,
   `unattemptedChildPolicy`, `gates`, `tokens`), with the first four present (anything else is
   `ENVELOPE-028`, and its message names `ENVELOPE-027` for `order`, `index` or `position`); a
   non-empty string widgetId (`ENVELOPE-007`); an installed module that is not the conformance
   probe (`host:module-not-installed`, `host:probe-module`); an integer `configVersion` of at
   least 1 (`ENVELOPE-029`); policies and gates only on an entry with `slots`
   (`host:container-keys-without-slots`); `tokens` of the right shape (`TokenShape`, ENVELOPE-036);
   and the container rules under Containers below.
2. `StructureCheck`, which runs `webnubs/laravel`'s `EnvelopeCheck`: the structure faults of
   `ENVELOPE-042` (a duplicate widgetId or slotId; a dangling, doubly claimed or self-claimed
   child; containers holding one another in a ring), the gate faults of `ENVELOPE-043` and the gate
   grammar (`ENVELOPE-035`, `CONTAINER-028`), and each container's agreement with its slot
   fields (`ENVELOPE-048`, from the slot fields recorded at install, FORM-058). The same verdicts
   as content-validate and the viewer's `checkGates`, held to `spec/cases/envelope/`, so the host
   refuses what the learner page would refuse.
3. Each entry's settings, in PHP (`ContentCheck`): its `configVersion` is its module's installed
   one (`MIGRATE-035`), and the browser's validator accepts its config (`FORM-055`). These are
   `webnubs/laravel`'s `NeedsAttention` and `SettingsCheck`, which reach the browser's verdicts
   (`spec/cases/settings/`), against the form schema's bytes re-verified against the install
   record. A module installed without a form schema is skipped.

The answer is HTTP 200 `{"ok":true}`, or `{"ok":false,"reason":"invalid","rule":...,"message":...,
"problems":[{rule, pointer, message, widgetId?}]}`. Pointers are whole-document ones, such as
`/widgets/3/config/title`. The agreement rules are named `envelope:<code>`, such as
`envelope:config-slot-missing`. A 4xx is only a request that is not a save: 404 (authoring off,
unknown content, or conformance content, which is never edited), 413 over 1 MiB, 419 no CSRF
token or `Sec-Fetch-Site: cross-site`, 422 `{"ok":false,"reason":"malformed"}` for invalid JSON,
nesting deeper than 64, or a body that is not exactly that shape. A check that cannot run, times
out or answers something unexpected writes nothing and answers 503
`{"ok":false,"reason":"unavailable"}`. Two authors saving one content instance: the last write
wins.

**Publish.** `POST /author/content/{content}/publish` takes exactly `{}`. It re-checks the whole
draft: everything a save checks, and also MIGRATE-044, that no entry needs attention. Every problem
across every entry is listed. With none, the draft's bytes (widgets and metadata) become the
published ones in one transaction. With no draft it is a no-op. The answer is `{"ok":true}` or the
same refusal shape as the save. The server does not run widget code; the widgets' own check is the
editor's, in the browser (LIFECYCLE-031). A client that posts `{}` directly skips it, and the
widget then refuses the content at render, as it always did.

**Create and copy.** Create mints a fresh `contentInstanceId` from the title (ENVELOPE-006,
ENVELOPE-010), publishes nothing, and starts a draft of one root entry from the chosen module: a
legible generated widgetId, its `{url, integrity}` reference, config `{}` at the installed
`configVersion`, and for a container `slots: []` with no policies, which the editor asks the
author to choose (ENVELOPE-033, ENVELOPE-034). That first entry is unfinished by design and is
not checked until the first save. A title is refused (`host:title`) when it is blank, over 200
characters, or carries a control character. The probe and an uninstalled path are refused as a
root. Content with nothing published is not on the learner index. The answer is
`{"ok":true,"url":<the new author page>}`.

Copy (`copyOf`) mints a fresh `contentInstanceId`, keeps every widgetId, and puts the source's
authoring copy and metadata in the new draft; nothing is published and no learner state is
copied. State is keyed by the (content, widgetId) pair, so the same ids in a new instance collide
with nothing. Missing or conformance content is `host:no-such-content`. The copy is checked whole
before it is written.

A generated id (the root widget's, and the content's own from its title) is a slug cut to 40
characters, then `-` and four characters starting with a letter, such as `seconds-per-day-7k2q`
(`WidgetIds`). The save does not apply that class's id policy to ids an author types in the
editor.

**Containers.** A container is a module whose form schema has a slot field (FORM-056). The host
reads that from the slot fields it recorded at install, never from a manifest. The entry carries
the structure: `slots` (a list of objects with exactly `slotId`, `childWidgetId` and `label`),
the two policies and the gates. The container's config carries where each slot goes, and the two
name the same slots in the same order (ENVELOPE-048). Every save checks:

- `slots` is a list of objects with exactly those three keys, the first two non-empty strings
  (`ENVELOPE-031`); another key, a retired `at` among them, is `ENVELOPE-028`;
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

A container may hold a container, and containers holding one another in a ring are refused
(`ENVELOPE-047`). Slots have no time and the protocol has no `slotTiming`: a widget that wants
times, as the video does for its intermissions, keeps them in its own config.

**Learner state.** Nothing here reads or writes a state, event or incident row. Removing a widget in the editor and publishing
leaves its stored rows where they are: the operator page marks each such row as belonging to a
widget no longer in the content, kept rather than deleted. Those rows still count toward the
whole-attempt total (StateStore measures every stored row), because changing that measure would
change STATE behaviour the conformance tier grades; the operator page says so. A rename in the
editor leaves the widget's stored state under the old id.

**The files.** `AuthoringFileController` finds a file by (installed module id, role, locale) and
never builds a path from the request. The role is `form-schema`, `catalog` or `migrations`; the
element manifest is never served, because the page takes the tag set from the install record.
The digest must be the row's current one. The bytes are read once from the row's own stored path
(canonical shape, not a link, inside the authoring root), hashed with the row's own algorithm,
and compared before one byte is sent; a mismatch is a 503 with no bytes. Responses carry
`Content-Type` (`application/json` or `text/javascript`, `charset=utf-8`),
`X-Content-Type-Options: nosniff` and `Cache-Control: private, max-age=31536000, immutable`.
Nothing on the render path references this route or reads `webnubs_installed_module_files` (MIGRATE-011).

**The preview.** It renders through the runtime's `viewer.js`, imported by bare specifier through
the page's import map, never bundled. It is given no adapter and no sink, the viewer's own
standalone mode: learner state and telemetry stay in memory, and nothing reaches `/grout/state`,
`/grout/events` or `/grout/incidents`. The viewer logs `[viewer] no adapter was supplied` with
`console.error` on each render; that is its documented operator diagnostic. The preview shows
only a document that validates whole, updates 300 ms after edits go quiet, keeps the last
renderable version when the current one is not, and says that nothing in it is saved.

**Theme.** An entry may carry `tokens` (ENVELOPE-036), and the save checks their shape only
(`TokenShape`); the viewer applies a value only to a declared token and only when it suits the
token's syntax. `loadWidget` hands the editor the widget's declared tokens with the host's values,
and the preview's `tokens` carries the host's values for every module, so the preview shows what
a learner will see. The host's own values are set on the Widgets page.

**Limits.**

- No authentication. The surface is local-only by default and says so.
- No multi-author concurrency: the last write wins. A save holds SQLite's write lock through its
  node checks (one structure check, and one content check per entry with a form schema). That is
  accepted for a local, unauthenticated surface.
- No media library. **Choose an asset** on an image field offers one thing: a placeholder image
  this host draws, `/placeholder/{width}x{height}` (each side 1 to 4000), a grey box with its size
  written on it. The page hands the editor the image's address with its attribution record
  (`resources/studio/placeholder.js`), and the editor writes the record into the document's
  `metadata.assets`, so content that uses it saves and publishes. On an audio field it fills in
  this host's one demo recording, `public/demo-media/three-notes.wav`, the same way and without
  asking anything.
- An image address an author types is refused unless the document already carries its record:
  nothing here can say who made it. The pages' policy takes images from this host only, so an
  address at an outside placeholder service would not load in any case.
- The placeholder is offered only when the page is served over https (as on a `.test` site),
  because an image field accepts no other scheme. Under `php artisan serve` the pick control
  stays disabled.
- No custom fields beyond the empty tag set every sample installs.
- No override catalog (FORM-035).
- No import or export, and no delete-content operation.
- A module that ships no form schema (webnubs-estimate) is not offered in the editor, because no
  host can author its config (FORM-001). Content that already names one still renders, and the
  widget's own check refuses its `{}`.

## Widget names

Wherever grout-host lists or heads a widget (the Widgets page, the content list's "Starts with" list,
the author page's widget types) it shows the name the widget gives itself: its form schema's
root `x-grout.name`, a key resolved in its catalog for the app's locale (FORM-042, FORM-043). A
module with no form schema, a schema that names nothing, no catalog for the locale, or a file that
fails its install record shows the title it was installed with instead: a manifest's `title`, or
the file name. A key the catalog lacks shows as the key. Read when the page is drawn, so a
reinstall that changes the catalog changes the name with nothing else to do.

## The Widgets page

`/author/widgets`, behind the same local-only switch as the author pages (no authentication),
linked from the content list. It lists every installed widget by name, the ones that
declare tokens first. Each of those is folded under a summary of how many values are set and
whether authors may theme it; opened, it shows a Theme section with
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

## Where things live

| Concern | Home |
|---|---|
| Hash parsing, INTEGRITY-003 | `WebNubs\Laravel\Integrity\` (`webnubs/laravel`). `HashAlgorithm` is a closed enum, so an unknown algorithm cannot become an `Integrity` |
| Install-time verification, INTEGRITY-001/002 | `WebNubs\Laravel\Registry\Installer`. Verifies every module, places each at `widgets/<hex16>/<file>` without overwriting, then records them in one transaction |
| Where the registry keeps its files | `config/webnubs.php` and the `grout_public` and `grout_authoring` disks in `config/filesystems.php` |
| The descriptor and the listed manifest | `grout.json` and `webnubs:manifest`, `webnubs/laravel`'s formats. See F-03 |
| Install record | `webnubs_installed_modules` table, `WebNubs\Laravel\Registry\Models\InstalledModule` (integrity cast to a value object) |
| Where a module's bytes are served | `webnubs_installed_modules.served_path`, derived by `Installer::servedPath()`. Never a key |
| A distribution's authoring inputs | `webnubs_installed_module_files` table, `InstalledModuleFile` model; the bytes under `storage/app/grout/authoring/<hex16>/` (the `grout_authoring` disk) |
| The installed schema's version and the tag set | `webnubs_installed_modules.config_version` and `custom_field_tags` |
| The form schema install gate | `WebNubs\Laravel\Registry\FormSchemaGate`, running `webnubs/laravel`'s `FormSchemaCheck` |
| AUTHORING-004's tag set | `WebNubs\Laravel\Registry\ElementManifest` |
| MIGRATE-035 on the render path | `webnubs/laravel`'s `ViewerInputs`, refusing with `ConfigVersionMismatch`: in the learner page one placement says so in its status line; the author page answers 503 |
| Content | `content_instances` table, `ContentInstance` model. Inert JSON that names modules by installed path |
| Faithful widget `config` | `app/Casts/AsContentWidgets` |
| Resolving content to what `createViewer` takes | `webnubs/laravel`'s `ViewerInputs`, over this app's `ContentInstanceResolver` (published `widgets` of a `ContentInstance`) |
| Import map | `webnubs/laravel`'s `RuntimeImportMap`, built from the active runtime's and player's own manifests |
| The runtime and player installs | `webnubs:runtime` and `webnubs:player` (`webnubs/laravel`), the `webnubs_prebuilt_sets` table |
| The studio's builds | `app/Grout/Runtime/RuntimeBuilds` (`grout:studio`). `RuntimeNotBuilt` is its "no active build" |
| `?v=` URL for `author-index.js` | `app/Grout/Viewer/HostAsset` |
| CSP and nonce | `webnubs/laravel`'s `PlayerPolicyHeader` middleware on every page route, `CspNonce` scoped singleton |
| Host-provided runtime modules | `@webnubs/host-runtime`: its `dist/runtime.json` names every specifier, file, integrity and substrate version; `webnubs:runtime` installs it |
| Browser boot | `@webnubs/player`'s `boot.js`, importing by bare specifier. The server has already resolved everything; the page carries `<x-webnubs::player>` |
| Learner identity | `WebNubs\Laravel\Delivery\Learner\LearnerResolver` is the seam; `AppServiceProvider` binds the package's `SessionLearnerResolver` |
| Learner state and the whole-attempt measure | `webnubs/laravel`'s `AttemptRecord` (the one encoder and byte measure) and `StateStore` |
| Stored state, events, incidents | `webnubs_learner_states`, `webnubs_learning_events` and `webnubs_state_incidents` tables, `webnubs/laravel`'s models |
| The browser adapter | `@webnubs/player`'s `adapter.js`, installed by `webnubs:player` |
| The operator page | `/operator/content/{content}`, `OperatorController`, `app/Grout/OperatorSummary`, `resources/views/operator/show.blade.php` |
| The author page | `Grout\AuthorController` (`show`, `save`), `resources/views/author/show.blade.php`, the Vue page `resources/studio/AuthorPage.vue` over `@webnubs/editor` |
| Its gate | `app/Http/Middleware/AuthoringEnabled`, `config/grout.php` `authoring.enabled` |
| Its build and `studio.json` | `grout:studio`, `scripts/build-studio.mjs`, a second `RuntimeBuilds` bound as `grout.studio.builds` |
| Its authoring files | `Grout\AuthoringFileController`, `app/Grout/Authoring/AuthoringFiles` (lookup, URL, verify-on-serve) |
| The settings check | `app/Grout/Authoring/ContentCheck`, running `webnubs/laravel`'s `SettingsCheck` and `NeedsAttention` |
| The preview's and Publish's viewer inputs | `app/Grout/Authoring/AuthoringViewerInputs`, over `ViewerInputs::forEntries` |
| The conformance tier's one-entry publish | `app/Grout/Authoring/EntryPublisher`, used by the authoring adapter |
| The open path on the server | `app/Grout/Authoring/MigrationRunner`, running `scripts/run-migrations.mjs` (`resolveBundle`, `recordsFrom`, `openEntry`, from `@webnubs/editor`'s built `dist/open.js`) under node's permission model |
| The delivery seams | `app/Grout/ContentInstanceResolver`, `WidgetThemeHostThemes`, the session learner, bound in `AppServiceProvider`; configured by `config/webnubs.php` `delivery` |
| Host conformance | `conformance/` (descriptor, probe, manifest, RESULTS.md), `app/Console/Commands/Conformance/`, `ConformanceContentSeeder`, `config/grout.php` `conformance.enabled` |
| The content list, create, publish and discard | `Grout\CompositionController`, `resources/views/author/index.blade.php`, `public/grout/author-index.js` |
| The whole-document save and the checks around it | `app/Grout/Authoring/ContentComposer` (`save`, `publish`, `create`, `discard`) |
| One widget type, for the editor's `loadWidget` | `Grout\WidgetTypeController`, `app/Grout/Authoring/EditorModuleReference` (pins a bare path to `{url, integrity}`) |
| The working copy | `content_instances.draft_widgets` and `draft_metadata`, read and written only through `ContentInstance` (`authoringWidgets`, `authoringMetadata`, `hasDraft`, `replaceAuthoringWidgets`, `writeDraft`, `publishDraft`, `discardDraft`) and `ContentComposer` |
| The whole-envelope structure check | `app/Grout/Authoring/StructureCheck`, running `webnubs/laravel`'s `EnvelopeCheck` |
| Generated ids and the id policy | `app/Grout/Authoring/WidgetIds` |

## Commands

| Command | Does |
|---|---|
| `webnubs:runtime {dir} \| --archive= --integrity=` | `webnubs/laravel`'s. Verifies `@webnubs/host-runtime`'s prebuilt `dist/` (or its `pnpm pack` tarball) against its `runtime.json` and tree digest, places it write-once as `public/grout/runtime/<build>/`, and makes it the active runtime. Prints `installed and active`, `already installed; now active`, or `unchanged`. A refusal changes nothing. |
| `webnubs:player {dir} \| --archive= --integrity=` | The same for `@webnubs/player`'s `dist/`, placed as `public/grout/player/<build>/`. Refused when its data format is not the one this host reads. |
| `webnubs:install {from} --manifest= \| --trust-on-first-install \| --archive= --integrity=` | `webnubs/laravel`'s. Verifies, then writes each module to `public/grout/widgets/<hex16>/<file>` and each distribution file to `storage/app/grout/authoring/<hex16>/<name>`, and records them. Never overwrites a file. Fails closed: if any module or file fails, nothing is recorded and no file this run created is left. With `--trust-on-first-install` the folder's `grout.json` names the layout (flags do when it has none; see Authoring inputs). Prints one row per module and file, then each module's `configVersion` and custom-field tags. |
| `webnubs:integrity {file}` | `webnubs/laravel`'s. Prints a file's integrity value (`sha512-<base64>`) on one line, for the `--integrity` option of `webnubs:install`, `webnubs:runtime` and `webnubs:player` when you packed the tarball yourself. A published tarball's value comes from its publisher. |
| `webnubs:install --package=<name>[@<version>] [--registry=] [--integrity=] [--allow-origin-change]` | `webnubs/laravel`'s. Installs a widget by name and version from an npm-compatible registry: shows the package and its hash, then installs the exact bytes on approval (a person confirming, or `--integrity` naming the hash). Records the origin. |
| `webnubs:outdated` | `webnubs/laravel`'s. Lists installed widgets whose registry names a newer stable `latest`. Installs nothing; exits 1 if any registry could not be asked. |
| `grout:studio` | Builds `resources/studio` (the author page) with the workspace's Vite and `@vitejs/plugin-vue`, and publishes it as `public/grout/studio/<build>/`. Records the build in `storage/app/grout/studio.json`, and the node that ran it in `node.json`. Prints `published and active`, `unchanged`, or `already published; now active`. |
| `webnubs:manifest [path...]` | Prints the whole install record, or only the named modules (by path or name), as a listed manifest for `--manifest`. A path that is not installed is an error. |
| `grout:conformance:{install,operator-log,migrate,authoring,render}` | The host conformance tier's adapters: one JSON request on stdin, one JSON answer on stdout (see Conformance). Refuse unless `grout.conformance.enabled` is strictly `true`. |

## Persistence

The page hands the viewer an adapter, so a learner's answers survive a reload. The adapter is
`public/grout/adapter.js`. It talks to Laravel endpoints with a bearer token, scoped to one learner
and one content instance, and nothing else authenticates them.

### Delivery is `webnubs/laravel`'s

The learner endpoints, the token, the page's player markup and the whole-attempt store are the
package's (`php/laravel/src/Delivery`), switched on by `config/webnubs.php`'s `delivery` block
(`routes`, the `grout` prefix, `throttle:grout` on the bearer routes and the refresh). The browser
side is `@webnubs/player` (the adapter, the boot scripts, `grout-embed.js`), installed by
`webnubs:player`. This app does not restate their contracts; see their READMEs. What is true of this
host:

| Method | Path | Group |
|---|---|---|
| GET, PUT | `/grout/state/{content}/{widget}` | bearer |
| POST | `/grout/events` | bearer |
| POST | `/grout/incidents` | bearer |
| POST | `/grout/tokens` | `web` (session + CSRF) |
| GET | `/grout/frame/{content}` | `web` + the frame policy; 404 unless `GROUT_ISOLATION=frame` |

- **Bearer only.** The first four run without the session and without CSRF; the token minted for
  the page's learner and one content id is their only credential. The learner key reaches the
  browser in no response, page or data block.
- **Content.** `{content}` is a `ContentInstance` `public_id`, found through this app's
  `ContentInstanceResolver`, whose model scope hides conformance content unless the conformance
  gate is on. `{widget}` must be in the published envelope, or the answer is 404.
- **Capacity.** 65536 bytes, provenance `grout-host-database`, set with
  `GROUT_STATE_CAPACITY_BYTES` (`config/webnubs.php`, `delivery.capacity_bytes`). It is one total per
  learner and content, in encoded UTF-8 bytes (STATE-008..012); a write over it is refused whole
  with `budget`, and STATE-010's floor of 4096 fails at construction. A PUT body over 4 x capacity
  is refused before it is decoded.
- **Tokens.** `GROUT_TOKEN_TTL` (default 7200 seconds) and `GROUT_TOKEN_REFRESH_GRACE` (default a
  day); expired rows are pruned daily by the scheduler (`routes/console.php`), so a deployment
  runs `php artisan schedule:run` from cron.
- **The learner.** Anonymous, one per browser session (the package's `SessionLearnerResolver`,
  bound in `AppServiceProvider`). A platform with authenticated users binds its own
  `LearnerResolver` there. When the session expires (120 minutes) an anonymous learner's state is
  orphaned, which is inherent to an anonymous learner.
- **Framing.** `StateFramingPinTest` runs the player's `adapter.js` itself in `node` and compares
  its `hostBookkeepingBytes` with the package's `AttemptRecord::framingBytes` for hostile widget
  ids, so `php artisan test` catches drift on either side.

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

### Faithful config

Authored content is read the same way. `ContentInstance::widgets` uses the `AsContentWidgets`
cast, which decodes in object mode. Each widget's `config` reaches the page's data block
exactly as authored: `{}` stays `{}`, and `{"0":"z"}` stays an object. The old `array` cast turned
them into `[]` and `["z"]`. It is a class cast rather than Laravel's `object` cast, because that
cast's dirty check treats `{}` and `[]` as equal and silently drops an update between them.

### The operator page

`/operator/content/{content}`, linked from each content page, shows this session's learner:
each widget's stored state and byte size, the whole-attempt total against capacity (from the
same `AttemptRecord` measure the write path refuses on), the last 50 events, and the incidents,
each with its source: observed by this server, reported by the widget (a discard), or
client-reported (a write the viewer in the learner's browser refused).
For content with a container it also lists each container's slots, with each child's stored
bytes, its policies and its gates (see Containers). A stored row whose widget the published
content no longer carries is marked as belonging to a removed widget: kept, not deleted, and still
counted in the whole-attempt total (see The author page).
It is under the player's CSP and escapes every stored value.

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

A container's structure lives on its envelope entry (02-content-envelope.md §11,
ENVELOPE-031..035); its config only says where each slot goes (see The author page). There are
exactly four keys: `slots`, `aggregationPolicy`,
`unattemptedChildPolicy` and `gates`. `ViewerInputs` copies each one per key, verbatim,
only when the stored entry has it, checked with `array_key_exists`:

- a present `null` stays `null`;
- `slots: []` reaches the page as `[]`, and an absent `slots` stays absent. A container with
  no children and an entry that is not a container are different facts;
- a leaf entry gains none of the four.

The values arrive value-exact through `AsContentWidgets`, which decodes in object mode.

### What is validated, and by whom

**Author-page saves are checked on the server.** Every save from the author page is checked
whole before it is stored: §11's shapes, ENVELOPE-032's label, both policy sets, and, through
node, content-validate's cross-entry pass, the viewer's own gate grammar and the slot agreement
(see The author page). So content built in this host cannot carry a dangling or doubly claimed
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
  itself (`self-claim`), containers holding one another in a ring (`claim-cycle`), and
  a repeated `slotId` (`duplicate-slot-id`);
- a policy that is absent or outside its closed set, and `weighted`, which it refuses at
  declaration because nothing authors weights;
- any gate outside the grammar (`slotId`, `observedSlotId`, `aspect` one of `attempted`,
  `responded`, `complete`, and `equals`).

Nothing on the runtime path checks widgetId uniqueness (the first entry wins) or that a slot
has a label (the container falls back to its ordinal step copy). The author page's save checks both
before it writes.

The host's own refusal is for two things, and a child's entry counts for both. An uninstalled
module is refused in the content's placement, naming `webnubs:install`. A widget entry whose
`configVersion` is not its module's installed form schema's is refused there naming MIGRATE-035
(see Authoring inputs). Both are a 503 on the author page, which resolves content the same way.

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
php artisan webnubs:install ../../widgets/container --trust-on-first-install
mkdir -p storage/app/grout/manifests   # storage/app is gitignored
php artisan webnubs:manifest widgets/webnubs-widget-container.js > storage/app/grout/manifests/container.json
php artisan webnubs:install ../../widgets/container --manifest=storage/app/grout/manifests/container.json  # every row prints "verified"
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
pnpm --filter @webnubs/widget-true-false webnubs:install
```

A kit nub ships a form schema, so an entry of it is authorable through `/author`, which an
webnubs-estimate entry is not (F-59). The kit, its checks and the limit of the verified reinstall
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

- `/content/{id}` becomes a thin outer page. Its import map holds only the player's entries and it
  runs no viewer: `<x-webnubs::player>` writes a placement whose data block names the frame URL, the
  host origin and the bearer endpoints, and the player's `boot.js` mounts the frame with
  `grout-embed.js`, exactly as a third party's page would.
- `/grout/frame/{id}` is the frame document, and it 404s in `inline` mode. It is served with
  `sandbox allow-scripts` as a CSP directive as well as an iframe attribute, and with the host
  origin written out (from the request's own URL) rather than `'self'`. Its origin is opaque: no
  cookies, no storage, no reach into the outer page. It carries the page's import map, which
  holds the port adapter only a frame imports, and never the bearer token.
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
`herd restart`. Check with `curl -sI https://<site>/grout/player/<build>/boot.js | grep -i access-control`.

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

Every module a page loads from grout-host carries SHA-384 integrity, taken from the install
records of the runtime and the player (their own manifests, verified against the bytes when
`webnubs:runtime` and `webnubs:player` placed them):

- the import map of the content page, the author page and the frame document: an `integrity`
  object keyed by each mapped URL (the runtime modules, `viewer.js`, the player's adapters), and by
  every other module file of the runtime, because the mapped modules import their shared chunks
  (`shared-*.js`) by relative URL and a URL with no key of its own loads unchecked;
- the module script tags: the player's `boot.js` and, in the frame document, `frame-boot.js`;
- the frame-mode outer page's map, which pins the player's three entries, `grout-embed.js` among
  them. A third party embedding a grout-host page pins `grout-embed.js` the same way, or with
  `<script type="module" integrity>`.

Widget modules are not in the map: the viewer fetches their bytes, checks them against the install
record, and imports what it verified, which is stricter. Each page also carries a small classic
script, nonced, that names a boot script that failed its integrity check or did not load in every
placement's status line, because a module that never runs cannot report itself.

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
php artisan webnubs:install conformance --trust-on-first-install
php artisan webnubs:install conformance --manifest=conformance/manifest.json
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
| `grout:conformance:install` | `webnubs/laravel`'s `Installer`, as `webnubs:install` does, against scratch roots under `storage/app/grout/conformance-scratch/` inside a rolled-back transaction. Each request module becomes a widget named `conformance-<id>` (lowercased) titled `<id>`; an id that cannot be a name is rejected. It re-encodes the suite's base64 digests to hex and changes nothing else. |
| `grout:conformance:operator-log` | `IncidentLog::forLearner`, the operator page's incident source, for each learner with an incident on conformance content. |
| `grout:conformance:migrate` | `MigrationRunner`: the editor's `resolveBundle` and `openEntry`, in node, `data:text/javascript` records only, under `--permission` with reads narrowed to the script and `@webnubs/editor`'s built `dist/`. |
| `grout:conformance:authoring` | `MigrationRunner` and `ContentCheck` for open, `ContentCheck` for needs-attention, and `EntryPublisher` (the one-entry publish this tier drives) for publish, on a transient conformance row that is rolled back. |
| `grout:conformance:render` | `ViewerInputs::forContent`, the content page's render path, over a transient install row whose `config_version` is the `FormSchemaGate` verdict. `ConfigVersionMismatch` is the refusal. |

No `validateEnvelope` command is declared: grout-host has no envelope validation for one to call
(RESULTS.md, F-56).

## Tests

`php artisan test` covers: each INTEGRITY requirement, fail-closed on a mismatch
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
the studio build's tree digest (order independence and framing), a symlink refused in a build,
publishing moving a build and recording it, an identical publish touching nothing, an existing
build never replaced, every malformed record giving "no active build", `?v=` equal to
`author-index.js`'s digest, every script URL on the page being immutable (a runtime, player or widget
digest directory), and nothing appearing under `public/` while a build runs or an install stages
(a stand-in `node` lists `public/` mid-build, through `grout:studio`). Installing the prebuilt
runtime and player, and refusing a bad one, are `webnubs/laravel`'s tests. The page tests here
install small fixture sets built from `tests/fixtures/runtime.json` (`tests/Support/PrebuiltFixtures`),
and `RuntimeFixtureTest` checks that fixture still maps what `@webnubs/host-runtime` maps.

The config tests cover `{}`, `{"0":"z"}`, nested empty objects and `[]` reaching the page
unchanged, through raw JSON and through the model, and an update from `[]` to `{}` persisting.

The persistence endpoints, the token, the store and the page's player markup are tested where they
live (`php/laravel/tests/Delivery`). What this app's tests cover is the seam: the state, events and
incidents routes answering 404 for hidden conformance content even with a valid token, a published
page carrying a bearer token and the data block, the page's CSP naming the nonce its import map
carries, the operator page's totals, 50-event limit, isolation and escaping, the scheduled token
prune, and `StateFramingPinTest` running the player's `adapter.js` in `node` against the package's
`AttemptRecord`.

`SeededConfigSchemaTest` holds every seeded config valid against its widget's form schema (see
Containers). `WidgetGalleryPageTest` holds the gallery's six leaves in order with their
installed integrities, and the seeder being idempotent. `NestedDemoTest` holds the nested demo
well formed and rendering.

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
MIGRATE-035 refusal in the placement's status line, including a container child's mismatch. It also holds that a module with no
installed schema is never refused.

The author-page tests use temp roots, a temp studio build and the real sample distributions.
`AuthorPageTest` holds the gate and its default, the page's CSP and single module script with
their integrity, the import map being the render path's own, the data block (the whole authoring
copy, the widget types by URL, name, package and container flag, the preview and the URLs), `{}`
staying an object, a stored SRI reference reaching the editor in the hex spelling, an entry pinned
by hash loading the version it names after an update, the preview covering every current module,
a widget type carrying its tokens and the host's theme, files served only by row identity
(traversal, a wrong digest, an unknown role and the element manifest all 404), tampered bytes
never served, a hostile `</script>` never appearing raw, links only when authoring is enabled, one
locale, and the 503 naming the command with no studio build. `AuthorSaveTest` holds a nested
document saved as the draft with its metadata while learners see nothing, a top-level list, the
slot agreement refusing a container whose settings lack a slot and slots on a widget with no slot
field, missing policies, an invalid setting two levels down refused at a whole-document pointer,
an unfinished widget saved and refused at publish, a saved draft publishing and rendering, CSRF,
malformed and oversized bodies, the removed composition and per-widget routes answering 404, the
widget-type route (installed facts, same-origin file URLs, 404 for an unknown or schema-less
module), and conformance content never saved. `ContentCheckTest` runs the settings check for
real, with no node, and proves a form schema that is not a JSON object fails closed.
`NodeBinaryTest` holds the node
resolution order for the migration runner, the one place this host still runs node (GROUT_NODE,
then the node `grout:studio` recorded in `storage/app/grout/node.json`, then
PATH), the record written once, and a recorded node that has gone failing closed with the choice
named. `StudioBuildTest` runs `grout:studio` twice in one place and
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
and `MigrateAdapterTest` that a records module cannot write a file.

The content-list, create and publish tests use the author page's temp world and real node
checks. `CompositionTest` holds create (a draft of one root widget, the fresh id, collisions,
title rules, a container root starting with no slots and no policies, the probe and uninstalled
modules refused as a root), copy (the source's authoring copy and metadata under a new id),
publish (byte-identical, a no-op without a draft, anything but `{}` malformed, and the
MIGRATE-044, MIGRATE-035 and FORM-055 refusals), discard, the whole-document check refusing a
duplicate id, a dangling slot and an `order` key, theme tokens of the right shape, the structure
check failing closed with stand-in scripts and a timeout, a fault after the UPDATE leaving both
columns unchanged, the gate, CSRF, malformed and oversized bodies, conformance content, the
list's CSP and one module script, a hostile title escaped, the index script building no markup
from strings, the draft column named only by the model and the composer, and a seeded page
byte-identical while its content has a draft. `CompositionContainerTest` holds a container saved
with its slots, a container holding a container, containers in a ring refused as ENVELOPE-047, a
slot carrying a position, an extra key or a retired time refused by key, slots in another order
than the config's refused, and gates surviving a save byte for byte.

`TrueFalseNubTest` holds a kit-built nub end to end, with webnubs-true-false's real form schema and
catalog attached from `widgets/true-false`: a root entry started with `{}`, publish refused until
its statement and answer are set, then saved into the draft, published, and carried by the content
page. It also holds `TrueFalseDemoSeeder` creating only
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
node --test tests/js/archive-install.test.mjs
```

`archive-install.test.mjs` runs `pnpm pack` on `widgets/mcq` and installs the tarball with `php artisan webnubs:install --archive`, pinned by its `sha512-` integrity. It needs the widget built, and it uses a scratch sqlite database and storage path, so the dev database and `public/` are untouched.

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
tree, and the test refuses any other host. It needs `webnubs:runtime`, `webnubs:player`, `grout:studio` and the MCQ
installed with its form schema. It covers an edited stem published and rendered on the content page (case A), a local check
refusal that sends nothing and focuses the field (B), a server refusal listed by field label
(C), Save draft keeping the edit unpublished (D), CSP (with a probe proving the collector fires)
(E) and axe (F). The test also migrates its scratch copy itself (`php artisan migrate --force`
with `DB_DATABASE` pointed at the copy):

```sh
node --test tests/js/author-page.browser.mjs
```

The Widgets page runs the same way (`tests/js/widgets-page.browser.mjs`, same prerequisites): a
saved host value and switch reach the content page's viewer and the learner's widget; every label
points at its own input across widgets that share token names; no CSP violation; axe finds
nothing.

```sh
node --test tests/js/widgets-page.browser.mjs
```

Concurrency needs a running host and real parallel requests, so it is a script rather than a
PHPUnit test: `tests/concurrency/burst.sh` (see Concurrency above).

## What this does not do

- **No authentication.** Learners are anonymous, one per browser session.
- **No authentication on the author pages.** The content list and the author page exist only
  where authoring is enabled, and say they are unauthenticated and local. There is no
  multi-author concurrency (the last write wins), no import or export, no asset picking and no
  delete-content operation (see The author page).
- **`grout:studio` needs the workspace.** `GROUT_WORKSPACE` defaults to the repository root,
  two directories up. The runtime and the player are prebuilt (`@webnubs/host-runtime`,
  `@webnubs/player`), and install from their `dist/` folders or their packed tarballs with no Node on
  the server; only the studio still builds here.
- **No envelope validation (ENVELOPE-004).** Nothing validates an envelope against the
  content-envelope schema, and the render path emits a fixed key set per entry. The published
  schema rejects the `{origin, path, integrity}` module form this host renders, so a check cannot
  be added until that is settled (conformance/RESULTS.md, F-56 and F-53).
- **No `grout:prune`.** Old widget digests and old runtime builds stay on disk (see Immutable URLs).
