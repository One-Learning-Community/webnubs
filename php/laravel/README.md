# webnubs/laravel

A Grout host for Laravel. Grout is an open protocol for interactive learning content: a widget
is a custom element, and a piece of content is plain JSON that says which widgets to show and
with what settings. This package gives a PHP host the checks it runs on that material, with the
same verdicts the browser reaches, and with no Node anywhere on the server.

The package has four parts: **validation**, which checks settings, content and form schemas;
**the widget registry**, which verifies, installs and records widgets; **learner delivery**,
which shows installed widgets to learners and keeps their state, events and incidents; and
**authoring**, which gives your own editor page what it needs and checks what it saves.

## Install

```bash
composer require webnubs/laravel
php artisan migrate
```

PHP 8.5 and Laravel 13. The package registers itself. Learners also need the prebuilt runtime and
player: see "Installing the runtime and the player".

## What it checks

There are five checks. Each is a plain class with no state, so you can construct it with `new`
or take it from Laravel's container (the service provider binds each one as a singleton).

| Check | What it decides | Call |
| --- | --- | --- |
| `SettingsCheck` | Whether one widget's settings satisfy the widget's form schema. | `check(mixed $value, object $schema, ?object $metadata = null): SettingsVerdict` |
| `EnvelopeCheck` | Whether a content document's containers hold together: each slot names exactly one other widget, no widget is claimed twice, no ring of containers holds one another, and each gate names its own container's slots. Pass `$slotFieldsFor` and it also checks that each container's settings place the same slots as its entry lists, in the same order (ENVELOPE-048). Give it the installed module's `slot_fields` for each entry, or null for a module you don't know. | `check(mixed $envelope, ?callable $slotFieldsFor = null): EnvelopeVerdict` |
| `SlotFields` | Where a form schema keeps slot ids, and which slot ids a config holds there. The installer records `of()` as the module's `slot_fields`, so you rarely call it yourself. | `of(mixed $formSchema): array`, `idsIn(mixed $config, array $slotFields): array` |
| `FormSchemaCheck` | Whether you may install a widget's `form-schema.json`. | `check(string $bytes): FormSchemaVerdict` |
| `NeedsAttention` | Which required fields have no value and no default. You refuse to publish content while any remain. | `derive(mixed $config, mixed $formSchema): list<NeedsAttentionEntry>` |

The classes live under `WebNubs\Laravel\Validation`.

### The settings check in more detail

`SettingsCheck` runs the JSON Schema 2020-12 keywords, then the protocol's own field checks on
top:

- A `url` field must hold an absolute `https` URL.
- An `asset-ref` field must hold an object whose `src` is an absolute `https` URL. The content's
  `metadata.assets` must also have an entry whose `source` is exactly that URL, which is why you
  pass the metadata in. A missing entry is reported at the asset's `src`.
- In a `markdown` or `markdown-inline` field, every link, image and link reference definition
  must point at an absolute `https` URL.

URLs are parsed the way browsers parse them, by PHP 8.5's built-in WHATWG URL parser. Markdown is
parsed by `league/commonmark`, set up with raw HTML and autolinks switched off, the same as the
browser's parser.

### Decode JSON in object mode

Every check expects JSON decoded with `json_decode($text, false)`. That keeps `{}` as an object
(`stdClass`) and `[]` as a list. If you decode into associative arrays, an empty object becomes
an empty array, and a check reading it can't tell the two apart.

The checks never throw on a decoded JSON value, and they never change the value you pass in.

## An example

```php
use WebNubs\Laravel\Validation\NeedsAttention;
use WebNubs\Laravel\Validation\Settings\SettingsCheck;

$schema = json_decode($formSchemaJson, false);
$config = json_decode($request->getContent(), false);

$missing = app(NeedsAttention::class)->derive($config, $schema);
$verdict = app(SettingsCheck::class)->check($config, $schema, $envelope->metadata ?? null);

if ($missing !== [] || ! $verdict->valid) {
    // Each error has a JSON Pointer into the config, and a message.
    return response()->json(['missing' => $missing, 'errors' => $verdict->errors], 422);
}
```

Every refusal carries a JSON Pointer (RFC 6901) to where the problem sits, so you can point the
author at the field. Install refusals also name the requirement in the Grout specification that
the document breaks, such as `FORM-041`.

## The widget registry

The registry installs a widget from its distribution, checks every file against an integrity value
before it uses it, places the files, and records what it installed. A distribution is the set of
files for one widget. It carries a descriptor, `grout.json`, at its root. The descriptor names the
widget, its module file and its optional files (element manifest, form schema, catalogs,
migrations). The Grout specification's section 8.7, "Distributions and install manifests"
(`spec/protocol/03-module-topology.md`), defines the descriptor and the archive rules.

### Installing

`WebNubs\Laravel\Registry\WidgetInstaller` has four install methods. Take it from the container.
Each returns `list<InstalledModule>` and throws `InstallRefused` when it refuses. The message of an
`InstallRefused` is one readable line: `{file} of {module}: {rule} at {pointer}: {message}`.

| Method | Installs from | What it refuses |
| --- | --- | --- |
| `installArchiveFile(string $path, string $integrity)` | A `.tgz` widget tarball on this server's disk, and the integrity value that pins it. | A path with a scheme (`ftp://`, `phar://`, ...) or one that is not a readable file; an archive over the size limit; the refusals below. |
| `installArchiveBytes(string $bytes, string $integrity)` | The bytes of a `.tgz` widget tarball already in memory, and the integrity value that pins it. The bytes are never taken for a path. | An archive over the size limit; a malformed or unsupported integrity value; bytes that do not hash to the integrity value; any archive the rules below refuse; a descriptor, file or form schema that fails its check. |
| `installFolder(string $dir, string $manifestFile)` | A folder, and a listed manifest (a JSON file) that gives the integrity of every file. | An unreadable or malformed manifest; a file missing from the folder, or whose bytes differ from the manifest; the same descriptor and file checks. |
| `trustFolder(string $dir)` | A folder whose own `grout.json` names its files. | A folder without a regular-file `grout.json`; a bad descriptor; the same file checks. |

`trustFolder` is trust on first install. It records the digests it finds and checks none of them
against anything, so it discharges no integrity requirement. `webnubs:manifest` prints a listed
manifest of what it recorded, and `installFolder` installs from such a manifest. `trustDescriptor(string $dir, Descriptor $descriptor)` does the
same for a folder with no `grout.json`, using a descriptor you build.

`installArchiveFile` and `installArchiveBytes` take an integrity value as `<algorithm>-<digest>`, in base64 or hex. `sha512-` in
base64, the form npm uses, verifies, and so does `sha256-` in hex. `pnpm pack` prints no hash; see
"Where the integrity value comes from" below.

An install is all or nothing. A refusal leaves no record, and removes only the files that run
placed.

### Archive rules

An archive is read in memory and never extracted to disk. The rules run in this order:

1. The size is checked against `max_archive_bytes` before the file is read.
2. The hash is checked against your integrity value before anything is parsed. A tarball whose
   bytes do not match is refused unread.
3. The archive is inflated in chunks with a cap of four times `max_archive_bytes`, so a
   decompression bomb is refused where it passes the cap.
4. The tar is read in memory. It is refused if it holds a symbolic or hard link, a device or
   FIFO, a GNU long-name header, a PAX global header, a name with `..` or an absolute name, a
   duplicate name, a bad header checksum, or a file over `max_entry_bytes`. A PAX extended header
   carries a `path` and a `size`, which are honoured. It may also carry timestamps, ownership, a
   `comment`, and `SCHILY.*` or `LIBARCHIVE.*` vendor keys, which are skipped. Any other PAX key is
   refused.
5. Files may sit in any order. `grout.json` may sit at the root or under exactly one top-level
   folder, such as the `package/` that `npm pack` and `pnpm pack` write. Mode bits and modified
   times are ignored.
6. The descriptor is read, and the files it names are taken from the archive. Because the
   archive's hash matched, each is covered by it.

### Placement

Placement is write-once. A module is served from
`{widgets_dir}/<first 16 hex of its sha256>/<file name>`, and that path is never overwritten
(ENVELOPE-015). If the same bytes are already at the target, the write is a no-op. If different
bytes are there, the install is refused. Reinstalling a widget at a new version puts the new
module at a new path and adds a version to the widget's record. The old served file stays, and so does
the old version (see "How content names a module").

### Widget identity

A widget's name is its `name` from the descriptor. Each widget also has a `path`, the logical path an
author sees (`widgets/<file name>`). Only one *current* widget may hold a path: a second widget whose
module file name is already taken is refused, and the message names the widget that holds it. What
identifies a particular module, though, is its `integrity`, the hash of its bytes.

### How content names a module

Stored content names a widget's module the way the Grout content envelope specifies:

```json
{"widgetId": "q1", "module": {"url": "https://example.com/grout/widgets/ebfec892542704dd/mcq.js", "integrity": "sha256-…"}, …}
```

`integrity` is what counts. When a page is built, the package finds the installed module whose bytes
hash to it. The `url` and its origin are never used to find it, so a mirror, a changed assets origin or
a widget reinstalled at another path doesn't orphan content. `ModuleReferences` builds the pair for a
row when you save content:

```php
$entry['module'] = app(ModuleReferences::class)->for($installedModule);
```

An older entry whose `module` is a bare logical path string still works. It names the *current*
version of that path.

**Updating a widget adds a version.** Installing new bytes under an existing name adds a row and
marks it current (`is_current`). The previous row stays installed, with its files, so content pinned to
its hash keeps rendering the code it was authored against. Installing bytes you installed before makes
that version current again. Use `InstalledModule::current()` for anything that lists or authors
widgets, and `InstalledModule::findByIntegrity()` to look one up by hash.

Two consequences. `webnubs:uninstall` removes one (see "Removing a widget"), but nothing prunes them for you, so they
accumulate until you do.
And activating a runtime checks every installed version, including old ones: a runtime that can't
supply an old version's externals is refused, naming it, because a page using that version would break.

### The two disks

| Disk | Holds | Why |
| --- | --- | --- |
| Module disk | The module files, under `module_prefix`. | Learners load these, so it has to be reachable from the web. |
| Authoring disk | The element manifest, form schema, catalogs and migrations files, under `authoring_prefix`, in a folder named for the digest. | Only authors read them. The editor loads them as code or data, and they must come from the page's own origin. The package's authoring route serves them (see "Serving authoring files"); this disk is not meant to be public. |

Either disk may be a local disk or any other Laravel filesystem driver. A local disk is written by
hard link from a staging folder. Any other disk is written through the filesystem contract.

`WebNubs\Laravel\Registry\AuthoringFiles` reads an installed widget's authoring files back. You
find a file by its record (module, role, locale), never by a path from a request. `verifiedBytes()`
hashes the bytes against the install record before it returns them, and throws if they differ.

### Serving authoring files

The editor needs a widget's form schema, catalogs and migrations on the page's own origin. The package
has a route for them, off by default:

```php
// config/webnubs.php
'authoring' => [
    'routes' => true,
    'prefix' => 'webnubs/authoring',               // <prefix>/<module id>/<role>/<locale or ->/<digest>
    'middleware' => ['web', 'auth', 'can:author'], // yours; the package adds no authentication
],
```

`AuthoringFiles::url($file)` gives the URL for an `InstalledModuleFile`. It throws if the route is off.
A URL is built only from identities: a module id, a role (`form-schema`, `catalog` or `migrations`; the
element manifest is never served), a locale or `-`, and the file's digest. Nothing from a request is a
path. The bytes are read from the authoring disk and checked against the install record before they
are sent, and a file that no longer matches answers 503 and is not sent. A digest that isn't the
row's is a 404, so a URL names one set of bytes and is cached for a year.

The migrations file is code. The route serves it for the editor only; nothing on the learner path
references it.

### Installing from a registry

You can install a widget by name and version from any npm-compatible registry: npm itself, or one you
run. You don't bring a tarball or a hash. The registry's metadata names the tarball and its hash, and
the package installs only what a person approves.

It takes two steps, and they share no state, so a host can run them as two requests.

1. **Inspect.** `RegistryInstaller::inspect('@acme/widget@1.2.0')` looks the package up, downloads it,
   reads it in memory and returns a `Candidate`. Nothing is installed. A tag such as `latest` works
   here, and the result names the exact version it stood for.
2. **Install.** `RegistryInstaller::install('@acme/widget@1.2.0', $approvedIntegrity)` takes that exact
   version and the hash the person approved. It asks the registry again and refuses if the hash has
   changed. It installs only bytes that match the approved hash. That hash is the pin.

A `Candidate` carries what a person needs to decide: the package and its exact version, the widget's
name and title, the version its own tarball states, what it imports and which of those the active
runtime doesn't supply, the module's size, the hash, and what the install would do to the widget of
that name (`Change::New`, `Update`, `Reinstall`, `Downgrade` or `OtherOrigin`).

From the command line:

```bash
php artisan webnubs:install --package=@acme/widget          # shows what it found, then asks
php artisan webnubs:install --package=@acme/widget@1.2.0 --integrity=sha512-...   # approves that hash
php artisan webnubs:outdated                                # lists widgets with a newer version
```

`RegistryInstaller::inspect()` returns a `Candidate`. Its `hasFormSchema` says whether the package
carries a form schema, so a wizard can refuse a widget the editor has no form for before it installs
anything. The install preview prints the same fact.

`--integrity` is how a script approves. There is no `--yes`: an install is approved by a person who has
seen the hash, or by whoever names it. `--registry=<url>` asks a different registry for one run.

**What is refused**

- A package whose widget isn't named for the package itself, or whose tarball states a different
  version from the registry's. Otherwise one package could install under another's widget name.
- Replacing a widget that was installed from a tarball, a folder or another registry. The host has to
  say so (`allowOriginChange: true`, or `--allow-origin-change`).
- A version whose metadata lists no sha256, sha384 or sha512 hash.
- A tarball that isn't on the registry's own host or a host its source lists, a plain `http://`
  address (except one on this machine), a redirect, or a body over the size limits. A server that
  fetches whatever address a remote file names can be turned on its own network, so these are closed.

**Where a widget came from.** The registry URL and package name are recorded in
`origin_registry` and `origin_package`. A tarball or folder install of the same bytes clears them,
because someone brought that file by hand, and new bytes by hand are a new version that has none.
Each version keeps its own origin.

**Updates.** `Outdated::check()`, which `webnubs:outdated` prints, asks the registry each widget came
from for its metadata. It lists the widgets whose `latest` tag is a stable version above the installed
one. It downloads and installs nothing: an update is a new approval of an exact version. A registry
that can't be asked is listed under `failed` and doesn't stop the others, and the command exits 1.

**Configuration.** `webnubs.sources` holds a `default` registry (npmjs.org) and `scopes`, which map a
package scope to its own `url`, `token` and `tarball_hosts`, as `.npmrc` does. Keep tokens in your
environment, not in the database. A token is sent only to its own registry's origin.

```php
'sources' => [
    'default' => ['url' => 'https://registry.npmjs.org', 'token' => null, 'tarball_hosts' => []],
    'scopes' => ['@acme' => ['url' => 'https://npm.acme.example', 'token' => env('ACME_NPM_TOKEN'), 'tarball_hosts' => []]],
],
```

This doesn't check npm's signature or provenance, and it doesn't list or search widgets. The package
trusts the registry to give the right hash for a version, and the person's approval to say it's the
right widget.

### Removing a widget

```bash
php artisan webnubs:uninstall @acme/widget                       # every version, after asking
php artisan webnubs:uninstall @acme/widget --integrity=sha256-…  # one version
php artisan webnubs:uninstall @acme/widget --force               # don't ask
```

`Uninstaller::widget($name)` and `Uninstaller::version($name, $integrity)` do the same from code, and
return an `UninstallReport`. A version is named by its hash, in hex or base64. The current version can't
go while older ones stay: remove the whole widget, or install the version you want to keep so it
becomes current. Files are shared by content, so a file goes only when no remaining version uses it.

The package can't see your content. If any of it still names a version you remove, that placement
stops rendering and says the module isn't installed. Check your content first.

### Where the integrity value comes from

If you install from a registry (see above), you don't need this section: the registry gives the hash.
It is for a tarball you hold.

`--integrity` is a fingerprint of the tarball: its sha512 hash. The install commands won't take a
tarball without one. It's how they know the file is the one you meant to install, byte for byte.

Where you get it depends on whose tarball it is.

**A widget someone else published.** Ask the publisher, or read it from the registry. For a package
on npm, this prints it:

```bash
npm view <name>@<version> dist.integrity
```

Take it from the publisher when you decide to trust the package, and keep it. From then on, the
install commands refuse any file that doesn't match, so a later swap is caught. Don't take the value
from a mirror, or from a link that also handed you the file: a swapped file would come with a
matching hash.

**A tarball you packed yourself.** `pnpm pack` doesn't print a hash, so ask the package for one:

```bash
php artisan webnubs:integrity path/to/widget.tgz
# example output: sha512-iOSBg+Iked7nVJr2n876dwB/lihNJD1pQbyB5tKqY+3QnDQ+DhOSGOZbScZP/u8PJoOUfv0iAOwzrKmsIOLayA==
```

It prints that one line and nothing else, so it drops straight into the install command:

```bash
php artisan webnubs:install --archive=widget.tgz --integrity="$(php artisan webnubs:integrity widget.tgz)"
```

On a machine without the package, the same value comes from
`echo "sha512-$(openssl dgst -sha512 -binary widget.tgz | openssl base64 -A)"`. The hex form works too:
`shasum -a 512` prints it, followed by the file name. Keep only the hex and write it as `sha512-<hex>`.

A hash you take from the file in your hand only proves the file hasn't changed since. It says
nothing about who made it. That's fine for something you built yourself. For anything that came from
someone else, use the publisher's value.

### Commands

`php artisan webnubs:install` installs and records widgets. It prints a table of what it placed and
exits non-zero when it refuses.

| Form | What it does |
| --- | --- |
| `webnubs:install --archive=<file> --integrity=<value>` | `installArchiveFile`. Stands alone: it takes no folder and no other flag. |
| `webnubs:install --package=<name>[@<version>] [--registry=<url>] [--integrity=<value>] [--allow-origin-change]` | `RegistryInstaller`. Shows the package, then installs on approval. Stands alone like `--archive`. |
| `webnubs:install <folder> --manifest=<file>` | `installFolder`, every file verified. |
| `webnubs:install <folder> --trust-on-first-install` | `trustFolder` when the folder has a `grout.json`. Digests are recorded, not checked. |

`php artisan webnubs:outdated` lists the installed widgets that have a newer version in their registry.
It changes nothing.

`php artisan webnubs:uninstall <name> [--integrity=<value>] [--force]` removes a widget or one version.

`php artisan webnubs:integrity <file>` prints a file's integrity value, `sha512-<base64>`, on one line:
the value the install commands take as `--integrity`.

Without a `grout.json`, `--trust-on-first-install` takes these flags to describe the folder:

| Flag | Meaning |
| --- | --- |
| `--name`, `--title` | Required: the widget's name and title. |
| `--module` | The module file. Default: the one `*.js` directly in the folder. |
| `--elements`, `--schema`, `--migrations` | The element manifest, form schema and migrations files. |
| `--i18n` | A directory of `*.json` catalogs, each named for its locale. |

These flags are refused beside `--manifest` or beside a `grout.json`. `--integrity` goes only with
`--archive`.

`php artisan webnubs:manifest [paths...]` prints a listed manifest of the install record, or only
of the modules named by path or widget name. If a name is not installed it prints nothing and
fails. `installFolder` can install from that manifest, and every file is then verified.

### Config

Publish it with `php artisan vendor:publish --tag=webnubs-config`. The keys sit under
`webnubs.registry`.

| Key | Default | Meaning |
| --- | --- | --- |
| `module_disk` | `public` | The disk module files are placed on. |
| `module_prefix` | `grout` | The folder on that disk. |
| `widgets_dir` | `widgets` | The folder inside the prefix that holds modules. |
| `authoring_disk` | `local` | The private disk for authoring files. |
| `authoring_prefix` | `webnubs/authoring` | The folder on that disk. |
| `staging` | `storage/app/webnubs/install-incoming` | Where a local placement stages bytes before hard-linking them into place. It has to sit outside the web root. An archive is read in memory and never waits here. |
| `max_archive_bytes` | 10 MiB | The largest archive accepted. |
| `max_entry_bytes` | 5 MiB | The largest single file inside an archive. |
| `max_metadata_bytes` | 5 MiB | The most metadata one registry lookup may return. |
| `http_timeout` | 30 | Seconds one registry request may take, reading its body included. |
| `http_connect_timeout` | 5 | Seconds to connect to a registry. |

Registries are set under `webnubs.sources`; see "Installing from a registry". The authoring route is set
under `webnubs.authoring` (`routes`, `prefix`, `middleware`); see "Serving authoring files".

### Tables

The package loads its migrations itself. To copy them into your app instead, run
`php artisan vendor:publish --tag=webnubs-migrations`.

| Table | Holds |
| --- | --- |
| `webnubs_installed_modules` | One row per installed version of a widget: `name` and `integrity` (together unique), `is_current`, `path` (shared by a current row and its superseded versions), `served_path`, `disk`, `archive_integrity` (set for an archive install), `version`, `title`, `externals`, `config_version`, `custom_field_tags`, `tokens`, `slot_fields` (where a container's settings place its children, recorded from its form schema at install). |
| `webnubs_installed_module_files` | One row per authoring file of a module: `role` (element manifest, form schema, catalog or migrations), `locale` (empty unless a catalog), `integrity`, `stored_path`, `source_path`. At most one per module, role and locale. Deleted with its module. |

The models are `WebNubs\Laravel\Registry\Models\InstalledModule` and `InstalledModuleFile`.

**Upgrading to 0.4.0.** The migration adds `slot_fields` and drops `slot_timing`, but it can't
read form schemas, so every module installed before the upgrade has no slot fields recorded.
Until a container widget is reinstalled (`php artisan webnubs:install` again; the same bytes
reuse their row and record the fields), an `EnvelopeCheck` given its recorded `slot_fields`
refuses content that uses it with `slots-without-slot-field`. Reinstall each container after
upgrading. A version you don't reinstall keeps no slot fields.

**Upgrading to 0.5.0.** Run the migrations: they add `webnubs_host_records` and
`webnubs_placement_results`. Two interfaces grew. `StateStore` has `readHostRecord()` and
`writeHostRecord()`, and `PlayerEndpoints` has `hostRecord()` and `result()`. A host that binds its
own implementation of either must add them. The player needs `@webnubs/player` 0.2.0 to use the
record and result endpoints; an older player simply doesn't call them.

**Upgrading to 0.6.0.** The install check has one new refusal, FORM-060: a form schema with a
required field drawn as a checkbox (`x-grout.field` is `boolean`) that has no `default` is
refused, reported at the property. A checkbox can't show that nothing is chosen, so the author
sees "no" while the value is unset and the save is refused as required. Nothing already installed
changes, but reinstalling such a widget now fails. Fix the schema one of two ways: give the field
a `default` (`false` counts), or, where the author has to decide and no answer is neutral, make it
an `enum` of two values with no `default`. Widgets that carry migrations then need a record that
converts the old value. No migration to run.

**Upgrading to 0.7.0.** Two loosenings, nothing to migrate. The install check
accepts a new field hint, `x-grout.recommended` (FORM-061), which earlier releases refuse as an
unknown member, so a widget that uses it installs only from this release on. The runtime supplies
three more modules, `@webnubs/widget-base/keys-multiple`, `@webnubs/widget-base/keys-reorder` and
`@webnubs/widget-base/media`: install the new runtime (`webnubs:runtime`) before a widget that
lists any of them as an external, or the externals check refuses the widget. In frame mode the
frame document's policy now carries `media-src`, the same sources as `img-src`, so a recording
plays there; the inline page already allowed media from this host. The audio, flashcard,
image hotspots and video widgets built after this release also need the new runtime
(`@webnubs/host-runtime` 0.6.0) for what they take from `@webnubs/widget-base`.

**Upgrading to 0.8.0.** One breaking change to stored content. An `asset-ref` field's value is
now an object (FORM-024, FORM-064): `{"src": "https://…"}` plus whichever of `alt`, `transcript`,
`poster` and `tracks` the widget declares, where earlier releases stored the bare address. The
install check refuses a form schema that still declares an asset as a string, and the settings
check refuses content that still holds one, so reinstall the audio, flashcard and image hotspots
widgets from builds made after this release and rewrite any content that uses them: `audio`
becomes `{src, transcript}`, a card's `image` becomes `{src, alt}`, and image hotspots' `image`
becomes `{src, alt}`. The package ships no migration for this, because nothing was in use. A
missing attribution is now reported at the asset's `src` (`/image/src`, not `/image`). Install
the new runtime (`@webnubs/host-runtime` 0.7.0) first: those widgets read assets through it.
The video widget built after this release plays a video file too, and needs the same runtime;
serve its video and caption files from an origin the page's policy lists for media.

**Upgrading to 0.9.0.** Nothing to migrate. A widget's form schema may give a rule its own sentence
(`x-grout.messages`, FORM-065), and the install check accepts it. Earlier releases refuse such a
schema, so upgrade before you install the multiple-choice or video widget from a build made after this
release. `DocumentCheck` now words every settings problem for an author, the way the editor does, and
`check($json, $locale)` takes the language for the widgets' own sentences. Without one it uses the
app's. `DocumentCheck` and `WidgetName` have new constructor arguments, which matters only if you build
them yourself and not through the container.

## Learner delivery

Learner delivery puts published content on a page and keeps what the learner does there. It has
three parts:

- A page builder. It turns a list of content ids into one import map, one boot script and a block
  of inert JSON per piece of content. The prebuilt player (`@webnubs/player`) reads those blocks in
  the browser and mounts each widget.
- Learner endpoints for state, events, incidents and token refresh. They are optional routes, and
  each one is a service you can call from your own routes instead.
- Two prebuilt sets, the runtime and the player. You install them with Artisan commands, the way
  you install a widget. Nothing on the server runs Node.

The package knows nothing about courses, users or authentication. It asks you two questions
through two interfaces.

### The two bindings

| Interface | The question it answers |
| --- | --- |
| `Delivery\Content\ContentResolver` | `find(string $contentId): ?PublishedContent`. What does this id mean, and which envelope is live for it? |
| `Delivery\Learner\LearnerResolver` | `current(Request): string` and `known(Request): ?string`. Who is the learner, as an opaque key? |

The package binds neither, because only your application knows what a content id means or who a
learner is. If you ask for either before binding it, the error names the interface and says how
to bind it.

`PublishedContent` holds the id, the envelope decoded in object mode, and an optional `title`.
The title is the display title you supply, and the frame's title uses it. When you give none, the
content id stands in.

```php
$this->app->bind(ContentResolver::class, MyContentResolver::class);
$this->app->bind(LearnerResolver::class, MyLearnerResolver::class);
```

The learner key is 1 to 64 characters, because the `learner_key` columns are `string(64)`. The page
refuses an empty key or a longer one with an exception that names your resolver class.

A content id is 1 to 255 characters and holds no `/`, because it is one segment of the state URL.
The page refuses an id with a slash.

The learner key scopes every state, event and incident row. It never reaches the browser: no
response, page or data block carries it.

`current()` may create a learner if your scheme does. `known()` only reports one that already
exists. The token refresh uses `known()`, so a refresh never creates a learner.

`SessionLearnerResolver` is a ready-made binding for an anonymous learner per browser session. It
keeps a random 128-bit key in the session, under `grout.learner_key`. The key is not the session
id, so regenerating the session doesn't lose the learner's state. Its `known()` needs a session
and accepts only a 32-character lowercase hex key. When the session expires, the learner's rows
stay but nothing can reach them.

### Config

The keys sit under `webnubs.delivery`. The package merges your values over these defaults.

| Key | Default | Meaning |
| --- | --- | --- |
| `routes` | `false` | Register the package's routes. |
| `prefix` | `webnubs` | The URL prefix and the route-name prefix (`webnubs.state.show`). |
| `bearer_middleware` | `[]` | Middleware added to the bearer routes, before the package's own bearer middleware. |
| `refresh_middleware` | `['web']` | Middleware for the token refresh route. It needs a session and CSRF. |
| `frame_middleware` | `['web']` | Middleware for the frame route, applied before `FramePolicyHeader`. Put your authentication here. |
| `assets_url` | `null` | The base URL the module disk is served from, such as a CDN. `null` uses the module disk's own URL for `module_prefix`. |
| `runtime_dir` | `runtime` | The folder for runtime builds, at `<module_prefix>/runtime/<build>/`. |
| `player_dir` | `player` | The folder for player builds, at `<module_prefix>/player/<build>/`. |
| `isolation` | `inline` | `inline` runs the viewer in the page. `frame` runs each piece of content in a sandboxed iframe. |
| `frame_sources` | `[]` | Origins a widget may frame on an inline page, such as the video widget's `https://www.youtube-nocookie.com`. |
| `asset_sources` | `[]` | Origins, besides your own, that content's images, recordings, videos and caption files may load from. See "Images, recordings and videos". |
| `token_ttl` | `7200` | Seconds a bearer token is valid. |
| `token_refresh_grace` | `86400` | Seconds after expiry that an old token can still prove its learner to a refresh. |
| `capacity_bytes` | `65536` | The most one attempt's state may take. It must be at least 4096, or construction throws. |
| `capacity_provenance` | `webnubs-laravel-database` | A label recording where the capacity came from. |
| `max_event_bytes` | `16384` | The largest event the events endpoint accepts. |

State requests are capped at four times `capacity_bytes`.

### Routes

With `routes` set to `true`, the package registers these. Each name is prefixed with `{prefix}.`.

| Route | Name | Middleware |
| --- | --- | --- |
| `GET`, `PUT /{prefix}/state/{content}/{widget}` | `state.show`, `state.update` | Bearer |
| `POST /{prefix}/events` | `events.store` | Bearer |
| `POST /{prefix}/incidents` | `incidents.store` | Bearer |
| `GET`, `PUT /{prefix}/host-record/{content}` | `host-record.show`, `host-record.update` | Bearer |
| `PUT /{prefix}/result/{content}` | `result.update` | Bearer |
| `POST /{prefix}/tokens` | `tokens.store` | `refresh_middleware` |
| `GET /{prefix}/frame/{content}` | `frame` | `frame_middleware`, `FramePolicyHeader` |

The frame route answers 404 unless `isolation` is `frame`.

`host-record` keeps the viewer's own record of what it observed, so a container's running score
and open gates survive a reload. It is one value per learner and content, written and read back
unchanged, and it counts toward the same whole-attempt capacity as the widgets' state. `result`
stores the latest result the viewer reported for each placed entry, a container's included, so a
host can grade from it. The score is computed in the learner's browser, as SCORM's is, so treat
it as the learner's claim.

The bearer routes run without a session, without CSRF and without the session's error sharing. The
token is their only credential, and it is good for one learner and one content id. `{content}` is
the raw string id, never a bound model. The package's routes ship with no throttle. Rate limiting
is yours: add one through `bearer_middleware` and `refresh_middleware`.

Only the token refresh uses the session. The page posts the content id (`contentInstanceId`) and
the token being replaced in the request body, and sends the CSRF token as the `X-CSRF-TOKEN`
header, not in the body. The refresh works out the learner in this order. First, the learner of the
replaced token, if it is unexpired or expired within `token_refresh_grace`. Then `known()`. If
neither gives a learner, the answer is 401: a refresh never creates one. The fresh token is for the
content id in the body.

### Calling the services from your own routes

Leave `routes` off and the package registers nothing. The same services are in the container, and a
route of yours can call them. This route runs the state endpoint under the bearer middleware:

```php
Route::middleware(Bearer::class)
    ->put('/my/state/{content}/{widget}', fn (Request $request, string $content, string $widget) => response()->json(
        app(StateEndpoint::class)->write(
            app(LearnerScope::class)->forState($request, $content, $widget),
            $request->getContent(),
        ),
    ))->where('widget', '.+');
```

The services are `StateEndpoint`, `EventIntake`, `IncidentIntake` and `TokenRefresh`, in
`WebNubs\Laravel\Delivery\Http`. A refusal one of them throws renders itself, so your route needs
no handling for it.

Pages still need to tell the browser where the endpoints are. They get that from
`PlayerEndpoints`, which has `state()`, `events()`, `incidents()`, `tokenRefresh()`,
`hostRecord()`, `result()` and `frame($contentId)`. The default implementation finds the package's routes by name. A host that
routes the services itself binds its own:

```php
$this->app->bind(PlayerEndpoints::class, MyEndpoints::class);
```

### Installing the runtime and the player

Learners need two prebuilt sets on the module disk. The runtime is `@webnubs/host-runtime`: the
viewer and the host-provided modules (Lit among them) that widgets import by bare name. The player
is `@webnubs/player`: the page glue. Each comes with a descriptor, `runtime.json` or `player.json`,
that names every file and its integrity.

```bash
php artisan webnubs:runtime path/to/host-runtime/dist
php artisan webnubs:player  path/to/player/dist

# or from a tarball made by `pnpm pack`, pinned by its integrity value
php artisan webnubs:runtime --archive=webnubs-host-runtime-0.0.0.tgz --integrity=sha512-...
php artisan webnubs:player  --archive=webnubs-player-0.0.0.tgz      --integrity=sha512-...
```

If your app already has the packages installed with npm or pnpm, point at the installed folder and
copy nothing:

```bash
php artisan webnubs:runtime --from-package=node_modules/@webnubs/host-runtime
php artisan webnubs:player  --from-package=node_modules/@webnubs/player --tree=<build>
```

`--from-package` reads the package's `dist/` and installs it as a folder is installed: the files vouch
for themselves through `runtime.json` or `player.json`, which is the same trust as a folder. It checks
the package's name, so the runtime is never installed as the player. A pnpm symlink is followed down to
`dist/`; anything inside `dist/` must be a regular file, and a symlink there is refused. The command prints the build and the package
version. `--tree=<build>` pins the build id (the digest of the whole set, which the command prints):
a different build is refused before anything is placed. Use it in a deploy to lock the build you tested.

If you have no `node_modules`, take the packages from npm as tarballs and pin them by the hash npm
reports:

```bash
npm pack @webnubs/host-runtime@<version>
npm view @webnubs/host-runtime@<version> dist.integrity      # the value to pass as --integrity
php artisan webnubs:runtime --archive=webnubs-host-runtime-<version>.tgz --integrity=sha512-...
```

The same works for `@webnubs/player` with `webnubs:player`. This is the one place Node is needed, on
a machine that builds or deploys, never on the server that serves learners.

The integrity value comes from the publisher, or from `php artisan webnubs:integrity <file>` for a
tarball you packed yourself. See "Where the integrity value comes from".

The command verifies every file against the descriptor, places the set as an immutable build at
`<module_prefix>/<runtime_dir or player_dir>/<build>/`, and makes it the active one. The build name
is a digest of the whole set. Running the command again with the same set prints "unchanged" and
rewrites nothing. A set that is already placed but not active becomes active.

The command refuses, and leaves the active set as it was, when:

- you give both a folder and `--archive`, or neither, or `--from-package` beside either of them;
- you give `--archive` without `--integrity`, or `--integrity` without `--archive`, or `--tree` without `--from-package`;
- a file is missing, or its bytes differ from the descriptor, or the tarball doesn't match its
  integrity value;
- the player's `dataFormat` isn't the one this package writes (1).

A widget's `externals` are the bare specifiers it imports and doesn't carry. The runtime's import
map has to supply every one (MODULE-039). The package checks this at three moments, and each
refusal names the module (or the player) and the specifier:

- Installing a widget, against the active runtime. With no runtime active there is nothing to check
  against, so the widget installs.
- Activating a runtime, against every installed widget and the active player.
- Activating a player, against the active runtime.

### Putting content on a page

Two Blade components do it. Put the head component in your layout's `<head>`, and the player where
the content goes:

```blade
<head>
    <x-webnubs::player-head :contents="['intro-quiz', 'lesson-2']" />
</head>
<body>
    <x-webnubs::player :contents="['intro-quiz', 'lesson-2']" />
</body>
```

`player-head` writes the import map. `player` writes one placement per content id, then the boot
script. If you don't use `player-head`, `player` writes the import map itself, which is valid in
the body as long as it comes before the first module script. Either way the page carries one
import map, and asking for the same list twice mints one token per placement, not two.

An id may appear once per page. A placement's id is its state scope, so a second placement of the
same content would share state with the first. The page builder throws `InvalidArgumentException`
if you list one twice, or list an id your `ContentResolver` doesn't know.

A placement can fail without taking the page down. If content names a module that isn't installed,
or names a `configVersion` the module's form schema isn't at, that placement shows the reason in its
own status line and the rest still mount. The line is hidden once everything in the placement has
mounted. If the runtime or the player isn't installed, the page
throws `RuntimeNotInstalled` or `PlayerNotInstalled`. A page that only views or edits content needs the
runtime alone: `RuntimeImportMap::forPage()` maps the runtime, and adds the player's entries only when a
player is installed.

To write the markup yourself, ask `PlayerPage` for the data:

```php
$data = app(PlayerPage::class)->render(['intro-quiz'], $request);

$data->importMap();       // ['imports' => [...], 'integrity' => [...]]
$data->placements();      // list<Placement>; each has a block or a refusal message
$data->bootUrl();         // and bootIntegrity()
$data->nonce();           // for the inline scripts
$data->policy();          // the Content-Security-Policy directives
```

The player's data contract, which the placements follow, is in `packages/player/README.md`. Import
maps use top-level `imports` and `integrity` only, never `scopes`.

### The content security policy

`PlayerPolicy::directives()` returns the page's policy as `array<string, list<string>>`, and
`header(array $directives)` joins them into a header value. Two entries in `script-src` matter. The
viewer imports each widget from a `blob:` URL built from bytes it has just verified, so `blob:` is
required. The import map is an inline script, so it needs the page's nonce. Without the nonce the
browser drops the map without saying so, and every widget then fails with "Failed to resolve module
specifier". Don't use `'unsafe-inline'` to get around that.

If your application already sets its own policy, merge these directives into it, source by source,
instead of replacing yours:

```php
$policy = app(PlayerPolicy::class);

foreach ($policy->directives() as $directive => $sources) {
    $mine[$directive] = array_values(array_unique([...($mine[$directive] ?? []), ...$sources]));
}
```

If it doesn't, add the `PlayerPolicyHeader` middleware to the routes that show the player. It
reads the nonce after the page is built, so the header carries the nonce the page used. The
middleware isn't registered globally.

```php
Route::get('/learn', LearnController::class)->middleware(PlayerPolicyHeader::class);
```

Some pages run the viewer inline whatever the learners' isolation is, such as an editor's preview.
Give those the `inline` parameter, `PlayerPolicyHeader::class.':inline'`, and they get the inline
policy even when `isolation` is `frame`.

When the assets come from another origin, that origin is added to `script-src` and `connect-src`
(and to the style and image sources in frame mode). The origins in `asset_sources` are added to `img-src`
and `media-src`, on an inline page and in the frame document.

### Frame mode

With `isolation` set to `frame`, each piece of content runs in its own sandboxed iframe with an
opaque origin, behind `grout-embed.js`. The outer page holds the bearer token and the endpoints and
none of the content. Its import map holds only the player's entries, and its policy drops `blob:`
and allows framing only your own origin.

The frame document comes from the `frame` route. `FramePolicyHeader` gives it a policy that
repeats the iframe's `sandbox allow-scripts`, so the document is sandboxed even if someone opens
it directly. The frame answers 404 for an id your resolver doesn't know and for content the
player would refuse. A refusal is logged at info level, with the content id as context, and the
outer page has already shown the reason.

If you route the frame yourself, bind a `PlayerEndpoints` whose `frame()` points at your route, and
render the document with `PlayerPage::frame($contentId)` and `PlayerPolicy::frameDirectives()`.

### Assets on another origin

Set `assets_url` to the base URL the module disk is served from, such as a CDN or a mirror. The
widgets, the runtime and the player all sit beneath it. The import map's URLs, the policy's sources
and the frame document's policy all name that origin, and every file keeps its integrity value.

In frame mode the frame document's origin is opaque, so the viewer's fetches from inside it carry
`Origin: null`. The CDN must answer them with `Access-Control-Allow-Origin: *` (or allow the
`null` origin), or the frame cannot load the widgets.

### Pruning tokens

Expired bearer tokens stay in `webnubs_access_tokens` until you remove them. `AccessTokens::prune()`
deletes the ones that expired beyond the refresh grace, and returns how many it deleted. The
package doesn't schedule it. Schedule it yourself:

```php
Schedule::call(fn () => app(AccessTokens::class)->prune())->daily();
```

### Learner delivery tables

| Table | Holds |
| --- | --- |
| `webnubs_learner_states` | One row per learner, content id and widget: that widget's saved state. |
| `webnubs_learning_events` | The events the page reports. |
| `webnubs_state_incidents` | Failed or refused state writes, such as a budget refusal or a transport failure. A refused write of the viewer's record has an empty widget id. |
| `webnubs_host_records` | One row per learner and content id: the viewer's record of what it observed. |
| `webnubs_placement_results` | One row per learner, content id and placed entry: the latest result the viewer reported. An absent score has no value, never 0. |
| `webnubs_access_tokens` | Bearer tokens, stored hashed, each for one learner and one content id. |
| `webnubs_prebuilt_sets` | The installed runtime and player builds, and which of each is active. |

A state write that did not commit is never answered `ok`. If the store fails, the package records
a `transport` incident and rethrows.

## Adding the editor

`@webnubs/editor` is a Vue component that edits a whole piece of content. This package gives your page
what the component needs and checks what it sends back. The table, the page, the save route and who
may use them are yours. It needs `@webnubs/editor` 0.6 or later, and the runtime installed (see
"Installing the runtime and the player").

The example keeps lessons in a table and lets a signed-in author edit them.

### 1. Turn on the authoring route

The editor fetches each widget's settings form from your app. In `config/webnubs.php`:

```php
'authoring' => [
    'routes' => true,
    'middleware' => ['web', 'auth'], // who may read them; the package adds nothing of its own
],
```

### 2. Store the content as text

```php
Schema::create('lessons', function (Blueprint $table) {
    $table->id();
    $table->string('title');
    $table->longText('content')->nullable();
    $table->timestamps();
});
```

Don't give `content` an `array` or `json` cast. The content is already JSON text, and a cast would
encode it a second time.

### 3. The page and the save

```php
use App\Models\Lesson;
use Illuminate\Http\Request;
use WebNubs\Laravel\Authoring\DocumentCheck;
use WebNubs\Laravel\Authoring\EditorData;
use WebNubs\Laravel\Delivery\Http\Middleware\PlayerPolicyHeader;

Route::middleware('auth')->group(function () {
    Route::get('/lessons/{lesson}/edit', fn (Lesson $lesson, EditorData $editor) => view('lessons.edit', [
        'data' => [
            ...$editor->for($lesson->content, id: "lesson-{$lesson->id}"),
            'saveUrl' => route('lessons.update', $lesson),
            'csrfToken' => csrf_token(),
        ],
    ]))->middleware(PlayerPolicyHeader::class.':inline');

    Route::put('/lessons/{lesson}', function (Lesson $lesson, Request $request, DocumentCheck $check) {
        $verdict = $check->check($request->getContent());

        if ($verdict->ok()) {
            $lesson->forceFill(['content' => $verdict->json()])->save();
        }

        return response()->json($verdict);
    })->name('lessons.update');
});
```

Pass the check `$request->getContent()`, never `$request->input()`. Laravel's own decoding turns an
empty object into an empty list, which damages settings.

`resources/views/lessons/edit.blade.php`. The head component writes the import map the preview runs
on, so it goes before `@vite`:

```blade
<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
    <meta charset="utf-8">
    <title>Edit</title>
    <x-webnubs::editor-head />
    @vite('resources/js/lesson-editor.js')
</head>
<body>
    <div id="editor"></div>
    <script type="application/json" id="lesson-data">@json($data)</script>
</body>
</html>
```

### 4. The component

```bash
npm install vue @webnubs/editor
npm install --save-dev @vitejs/plugin-vue
```

In `vite.config.js`, add `vue()` from `@vitejs/plugin-vue` to `plugins`, and
`resources/js/lesson-editor.js` to the Laravel plugin's `input` list.

`resources/js/lesson-editor.js`:

```js
import { createApp } from 'vue';
import LessonEditor from './LessonEditor.vue';

const data = JSON.parse(document.getElementById('lesson-data').textContent);
createApp(LessonEditor, { data }).mount('#editor');
```

`resources/js/LessonEditor.vue`:

```vue
<script setup>
import { ref } from 'vue';
import WebNubsEditor from '@webnubs/editor';
import '@webnubs/editor/style.css';

const { data } = defineProps({ data: { type: Object, required: true } });
const editor = ref(null);
const problems = ref(null);
const saved = ref(false);

async function loadWidget(module) {
  if (!data.widgets[module]) throw new Error('this widget is not installed');
  return data.widgets[module];
}

async function save() {
  saved.value = false;
  const checked = await editor.value.check();
  if (!checked.ok) return; // the editor is already showing why

  let answer;
  try {
    const response = await fetch(data.saveUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-TOKEN': data.csrfToken },
      body: JSON.stringify(checked.content),
    });
    answer = response.ok ? await response.json() : { ok: false, message: `Not saved: the server answered ${response.status}.` };
  } catch {
    answer = { ok: false, message: 'Not saved: the server could not be reached.' };
  }

  problems.value = answer.ok ? null : answer;
  saved.value = answer.ok;
  if (answer.ok) editor.value.announce('Saved.');
}
</script>

<template>
  <WebNubsEditor
    ref="editor"
    :content="data.content"
    :widget-types="data.widgetTypes"
    :load-widget="loadWidget"
    :locale="data.locale"
    :preview="data.preview"
    :problems="problems"
  >
    <template #actions>
      <button type="button" class="wn-button" @click="save">Save</button>
      <span v-if="saved">Saved.</span>
    </template>
  </WebNubsEditor>
</template>
```

Then run `npm run build`. Use the build for this page, not `npm run dev`: the page's security policy
allows scripts from your own app, and Vite's dev server is another address.

A lesson whose `content` is null opens on a list of your installed widgets to start with.

### 5. Show it to learners

`PublishedContent::fromDocument()` turns the saved text into what the learner page takes, so your
`ContentResolver` is a lookup:

```php
public function find(string $contentId): ?PublishedContent
{
    if (preg_match('/^lesson-(\d+)$/', $contentId, $match) !== 1) {
        return null;
    }
    $lesson = Lesson::whereNotNull('content')->find($match[1]);

    return $lesson === null ? null : PublishedContent::fromDocument($contentId, $lesson->content, $lesson->title);
}
```

### What `EditorData` gives you

`for($document, id:, locale:, except:)` takes the stored text, or the same decoded with objects kept as
objects, or null for new content.

| Key | What it is |
| --- | --- |
| `content` | The document as stored, with each widget's address brought up to date. |
| `widgetTypes` | The widgets an author may add: every current one with a form schema, by name. |
| `widgets` | What `loadWidget` answers, by module address, for each of those and for every version the content uses. |
| `preview` | What the preview needs, built by the learner page's own code. |
| `locale` | The language of the forms: your app's, or the one you pass. `pt_BR` becomes `pt-BR`. |

`except` is a list of package names to keep authors from adding. Content that already uses one still
opens. It decides what the page offers, not what a save accepts: `DocumentCheck` takes any installed widget,
so if it matters, check the document's widgets in your save route too. A widget is found by the hash of its code, so content saved at one address opens at another.

### What `DocumentCheck` decides

It checks the whole document: its shape, that each widget is installed, that widgets inside other
widgets fit together, and each widget's settings against its form schema. `json_encode($verdict)` is the
answer the editor's `problems` takes.

| Call | True when |
| --- | --- |
| `ok()` | Nothing is wrong and nothing is missing. |
| `savable()` | Nothing is wrong, but required fields may still be empty. |

The editor's own `check()` already refuses an empty required field, so most apps need only `ok()`. If you
keep drafts and save without calling `check()`, save when `savable()` and publish when `ok()`.

`problems` and `unfinished` list what it found. Each entry has a `rule`, a `pointer` into the document, a
`message` for the author and a `widgetId`. The message is the widget's own sentence when the broken rule
has one, in the app's language or the one you pass as `check($json, $locale)`. If a widget's installed form schema is missing or changed, the
check throws `CheckUnavailable` and decides nothing. How large a document may be is yours to limit.

### Images, recordings and videos

- Every address has to start with `https://`, even while you test on your own machine.
- Sites other than your own have to be listed in `webnubs.delivery.asset_sources`. A file on a site that
  isn't listed can be saved, but the page won't show it.
- Each file needs an attribution record, which the editor writes when an author picks it through your
  `pickAsset`. An address typed by hand has none, and is refused. See the editor's README.

## How you know it agrees with the browser

The Grout specification publishes shared test cases in `spec/cases/`. Each case is a schema or
document, an input, and the verdict a conformant host must reach. This package's test suite runs
every one of them, and so does the reference JavaScript implementation, so the two can't drift
apart without a test failing. A test also fails if a new case file appears that nothing runs.

To run the tests from this folder:

```bash
composer install
vendor/bin/phpunit
```

The tests read the cases from this repository's `spec/cases/`, two folders up. The registry tests
run on Orchestra Testbench with an in-memory SQLite database.

## A known difference

PHP's WHATWG URL parser and the browser's disagree on a few rare hosts: one containing a
zero-width joiner, and an empty Punycode label such as `https://xn--.com`. PHP accepts them and
browsers refuse them. Nothing unsafe reaches a learner, because the browser refuses the widget
when it renders. But an author can save a link here that the learner's page then won't accept.

## Requirements

- PHP 8.5 or later. The package relies on PHP 8.5's built-in WHATWG URL parser (`Uri\WhatWg\Url`)
  so that URLs are judged exactly as a browser judges them.
- Laravel 13.
- The `zlib` extension (archive installs), and `pdo_sqlite` to run the tests.
- `opis/json-schema` and `league/commonmark`, which Composer installs. Laravel already depends on
  `league/commonmark`.

## Licence

Apache-2.0.
