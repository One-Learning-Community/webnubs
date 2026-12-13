# webnubs/laravel

A Grout host for Laravel. Grout is an open protocol for interactive learning content: a widget
is a custom element, and a piece of content is plain JSON that says which widgets to show and
with what settings. This package gives a PHP host the checks it runs on that material, with the
same verdicts the browser reaches, and with no Node anywhere on the server.

The package has two parts so far: **validation**, which checks settings, content and form
schemas, and **the widget registry**, which verifies, installs and records widgets. Learner
delivery (serving installed widgets to learners) comes next.

## What it checks

There are four checks. Each is a plain class with no state, so you can construct it with `new`
or take it from Laravel's container (the service provider binds each one as a singleton).

| Check | What it decides | Call |
| --- | --- | --- |
| `SettingsCheck` | Whether one widget's settings satisfy the widget's form schema. | `check(mixed $value, object $schema, ?object $metadata = null): SettingsVerdict` |
| `EnvelopeCheck` | Whether a content document's containers hold together: each slot names exactly one other widget, no widget is claimed twice, no container sits inside a container, and each gate names its own container's slots. | `check(mixed $envelope): EnvelopeVerdict` |
| `FormSchemaCheck` | Whether you may install a widget's `form-schema.json`. | `check(string $bytes): FormSchemaVerdict` |
| `NeedsAttention` | Which required fields have no value and no default. You refuse to publish content while any remain. | `derive(mixed $config, mixed $formSchema): list<NeedsAttentionEntry>` |

The classes live under `WebNubs\Laravel\Validation`.

### The settings check in more detail

`SettingsCheck` runs the JSON Schema 2020-12 keywords, then the protocol's own field checks on
top:

- A `url` field must hold an absolute `https` URL.
- An `asset-ref` field must hold an absolute `https` URL. The content's `metadata.assets` must
  also have an entry whose `source` is exactly that URL, which is why you pass the metadata in.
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
base64, the form npm and `pnpm pack` report, verifies, and so does `sha256-` in hex.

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
module at a new path and replaces the widget's record. The old served file stays.

### Widget identity

A widget's identity is its `name` from the descriptor. Installing a name that is already recorded
replaces that record. Each widget also has a `path`, the logical path content and manifests use to
name its module (`widgets/<file name>`). It is unique: a second widget whose module file name is
already taken is refused, and the message names the widget that holds it.

### The two disks

| Disk | Holds | Why |
| --- | --- | --- |
| Module disk | The module files, under `module_prefix`. | Learners load these, so it has to be reachable from the web. |
| Authoring disk | The element manifest, form schema, catalogs and migrations files, under `authoring_prefix`, in a folder named for the digest. | Only authors read them. The editor loads them as code or data, and they must come from the page's own origin. The host serves authoring files itself; this disk is not meant to be public. |

Either disk may be a local disk or any other Laravel filesystem driver. A local disk is written by
hard link from a staging folder. Any other disk is written through the filesystem contract.

`WebNubs\Laravel\Registry\AuthoringFiles` reads an installed widget's authoring files back. You
find a file by its record (module, role, locale), never by a path from a request. `verifiedBytes()`
hashes the bytes against the install record before it returns them, and throws if they differ.

### Commands

`php artisan webnubs:install` installs and records widgets. It prints a table of what it placed and
exits non-zero when it refuses.

| Form | What it does |
| --- | --- |
| `webnubs:install --archive=<file> --integrity=<value>` | `installArchiveFile`. Stands alone: it takes no folder and no other flag. |
| `webnubs:install <folder> --manifest=<file>` | `installFolder`, every file verified. |
| `webnubs:install <folder> --trust-on-first-install` | `trustFolder` when the folder has a `grout.json`. Digests are recorded, not checked. |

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

### Tables

The package loads its migrations itself. To copy them into your app instead, run
`php artisan vendor:publish --tag=webnubs-migrations`.

| Table | Holds |
| --- | --- |
| `webnubs_installed_modules` | One row per installed widget: `name` (unique), `path` (unique), `served_path`, `disk`, `integrity`, `archive_integrity` (set for an archive install), `version`, `title`, `externals`, `config_version`, `custom_field_tags`, `tokens`. |
| `webnubs_installed_module_files` | One row per authoring file of a module: `role` (element manifest, form schema, catalog or migrations), `locale` (empty unless a catalog), `integrity`, `stored_path`, `source_path`. At most one per module, role and locale. Deleted with its module. |

The models are `WebNubs\Laravel\Registry\Models\InstalledModule` and `InstalledModuleFile`.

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
