<?php

namespace WebNubs\Laravel\Registry;

use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use JsonException;
use stdClass;
use Throwable;
use WebNubs\Laravel\Delivery\ExternalsCheck;
use WebNubs\Laravel\Integrity\HashAlgorithm;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Validation\FormSchema\Vocabulary;
use WebNubs\Laravel\Registry\Distribution\Distribution;
use WebNubs\Laravel\Registry\Distribution\DistributionFile;
use WebNubs\Laravel\Registry\Distribution\DistributionModule;
use WebNubs\Laravel\Registry\Models\InstalledModule;
use WebNubs\Laravel\Registry\Models\InstalledModuleFile;
use WebNubs\Laravel\Registry\Placement\Placement;
use WebNubs\Laravel\Registry\Placement\PlacementFactory;
use WebNubs\Laravel\Validation\SlotFields;

/**
 * Install-time, server-side verification and placement of widget modules.
 *
 *   INTEGRITY-001  verify each module's content hash against the manifest BEFORE install
 *   INTEGRITY-002  reject an install whose computed hash differs, and report the mismatch
 *   INTEGRITY-003  reject a hash algorithm this host does not implement (see HashAlgorithm)
 *
 * A module arrives as a widget DISTRIBUTION: the module plus its element manifest, form
 * schema, locale catalogs and an optional migrations entry (FileRole). Every one of those files
 * is hash-covered exactly like the module (FORM-002, FORM-029, AUTHORING-004, MIGRATE-010, each
 * with INTEGRITY-002), and a mismatch on any one of them refuses the whole install.
 *
 * The flow is verify all, then check all, then place, then record:
 *
 *  1. Every module and every file is verified before any byte is written, so a bad file 2 never
 *     leaves file 1 half-installed. A reader (FolderReader, or an archive reader) has already
 *     read each file ONCE into a string; that string is what is hashed, checked, staged,
 *     re-hashed and placed.
 *  1b. The verified bytes are checked: an element manifest must be readable (ElementManifest),
 *     a form schema names only elements the descriptor supplies (MODULE-043), a catalog must be a flat key-to-string object (FORM-028), and every
 *     form schema across the whole install goes through the install gate (FormSchemaGate) in one
 *     batch, its `configVersion` taken from the gate's verdict. A migrations entry has no content
 *     check: it is code, it is hash-covered, and it is authoring-only.
 *  2. Each module is placed at an immutable, content-addressed path,
 *     `widgets/<first 16 hex of sha256>/<file>` (see servedPath()). A placed name is never
 *     overwritten (ENVELOPE-015): identical bytes already there are a no-op, and different
 *     bytes there are a refusal (see Placement). Distribution files are placed the same way on
 *     the PRIVATE authoring disk, at `<first 16 hex of sha256>/<canonical name>`
 *     (FileRole::storedName), so no URL for them exists (MIGRATE-011) and old versions stay.
 *  3. The install record is written in one transaction. The logical path stays the row's
 *     identity for content; the widget's name is its identity across versions; the served path
 *     is derived from the logical path and the bytes. A module's file rows are replaced by
 *     exactly the files this install verified. MODULE-038 holds here: a logical path held by a
 *     widget of a different name is refused.
 *
 * If placing or recording fails, the files THIS run created are removed. A file that existed
 * before the run is never deleted, because a cached page may still reference it.
 *
 * Not the same check the viewer does. The viewer verifies bytes at LOAD time
 * in the browser; that has no install to reject, so it does not discharge
 * these three. Only this tier is the audit artifact.
 */
final class Installer
{
    private const SAFE_FILENAME = '/^[A-Za-z0-9][A-Za-z0-9._-]*\.js$/';

    /** A catalog locale: the only distribution value that reaches a stored name (`<locale>.json`). */
    private const LOCALE = '/^[a-z]{2,3}(-[A-Za-z0-9]{1,8})*$/D';

    /**
     * @param  array<string, mixed>  $config  `config('webnubs.registry')`
     */
    public function __construct(
        private readonly PlacementFactory $placements,
        private readonly FormSchemaGate $formSchemaGate,
        private readonly array $config,
        private readonly ?ExternalsCheck $externals = null,
    ) {}

    public function widgetsDir(): string
    {
        return (string) $this->config['widgets_dir'];
    }

    /**
     * Where the bytes of a logical module path are served: the one place this rule lives.
     * `widgets/x.js` with sha256 `85c8d985…` is served at `widgets/85c8d9852f53d6ac/x.js`.
     */
    public static function servedPath(string $logicalPath, string $sha256Hex): string
    {
        return dirname($logicalPath).'/'.substr($sha256Hex, 0, 16).'/'.basename($logicalPath);
    }

    /**
     * @return list<InstalledModule> the rows this install wrote
     *
     * @throws InstallRefused nothing new is left on disk and nothing was recorded
     */
    public function install(Distribution $distribution): array
    {
        if ($distribution->modules === []) {
            throw new InstallRefused('Nothing to install.');
        }

        $verified = array_map(fn (DistributionModule $module) => $this->verify($module), $distribution->modules);
        $this->assertOneInstall($verified);

        $verified = $this->check($verified);
        $this->assertSuppliedExternals($verified);
        $this->assertFitsColumns($verified);

        // Refuse a taken module file before any byte is placed; the record transaction asserts it
        // again, because a concurrent install can take it in between.
        foreach ($verified as $module) {
            $this->assertSlot($module);
        }

        return $this->commit($verified);
    }

    /**
     * MODULE-038, within one install: two modules may not share a name, and two may not share a
     * module file name, because they would take one logical path.
     *
     * @param  list<VerifiedModule>  $modules
     *
     * @throws InstallRefused
     */
    private function assertOneInstall(array $modules): void
    {
        $names = [];
        $paths = [];
        foreach ($modules as $module) {
            if (isset($names[$module->name])) {
                throw new InstallRefused("This install carries \"{$module->name}\" twice. (MODULE-038)");
            }
            if (isset($paths[$module->path])) {
                throw new InstallRefused(
                    "\"{$paths[$module->path]}\" and \"{$module->name}\" both bring {$module->path}. Rename the module file of one. (MODULE-038)"
                );
            }
            $names[$module->name] = true;
            $paths[$module->path] = $module->name;
        }
    }

    /**
     * MODULE-039: when a runtime is active, every specifier a module declares in `externals` is one
     * its import map supplies. With no active runtime there is nothing to check against.
     *
     * @param  list<VerifiedModule>  $modules
     *
     * @throws InstallRefused naming the module and the specifier
     */
    private function assertSuppliedExternals(array $modules): void
    {
        foreach ($modules as $module) {
            $this->externals?->assertModule($module->path, $module->externals, $module->name);
        }
    }

    /** The width of the string columns the record is written to. */
    private const COLUMN_WIDTH = 255;

    /**
     * Refuse, before anything is placed, a value the record's columns cannot hold. The
     * descriptor puts no limit on a path (MODULE-035), so the width is this host's.
     *
     * @param  list<VerifiedModule>  $modules
     *
     * @throws InstallRefused
     */
    private function assertFitsColumns(array $modules): void
    {
        foreach ($modules as $module) {
            $values = [
                'name' => $module->name, 'module path' => $module->path, 'source' => (string) $module->sourcePath,
                'served path' => $module->servedPath, 'title' => $module->title,
            ];
            foreach ($module->files as $file) {
                $values["source of {$file->role->value}"] = $file->sourcePath;
            }
            foreach ($values as $what => $value) {
                if (mb_strlen($value, 'UTF-8') > self::COLUMN_WIDTH) {
                    throw new InstallRefused(
                        "Module \"{$module->name}\": the {$what} is ".mb_strlen($value, 'UTF-8').' characters long, over the '
                        .self::COLUMN_WIDTH.'-character width this host records. Shorten it.'
                    );
                }
            }
        }
    }

    /**
     * MODULE-038: a logical path is held by one widget name. Another name may not take it. Only a
     * CURRENT row holds a path: a superseded version keeps the path it was installed at, and its
     * name has moved on.
     *
     * @throws InstallRefused naming the widget that holds the path
     */
    private function assertSlot(VerifiedModule $module): void
    {
        $holder = InstalledModule::current()->where('path', $module->path)->where('name', '!=', $module->name)->first();
        if ($holder !== null) {
            throw new InstallRefused(
                "{$module->path} is already installed as \"{$holder->name}\"; \"{$module->name}\" can't take its place. "
                .'Rename its module file. (MODULE-038)'
            );
        }
    }

    /**
     * Content checks on the VERIFIED bytes. They run after every hash check has passed and
     * before anything is placed.
     *
     * @param  list<VerifiedModule>  $modules
     * @return list<VerifiedModule>
     *
     * @throws InstallRefused
     */
    private function check(array $modules): array
    {
        $items = [];
        $owners = [];
        $tags = [];
        $tokens = [];
        $schemas = [];
        foreach ($modules as $m => $module) {
            foreach ($module->files as $file) {
                match ($file->role) {
                    FileRole::ElementManifest => $tokens[$m] = ElementManifest::tokens(
                        ElementManifest::parse($file->bytes, $file->sourcePath, $module->path),
                    ),
                    FileRole::Catalog => self::checkCatalog($file, $module->path),
                    FileRole::FormSchema => null,
                    FileRole::Migrations => null,
                    FileRole::AuthoringModule => null,
                };

                if ($file->role === FileRole::FormSchema) {
                    $items[] = ['file' => $file->sourcePath, 'module' => $module->path, 'text' => $file->bytes];
                    $owners[] = $m;
                    $schemas[] = [$file, $module];
                }
            }
        }

        $configVersions = [];
        $slotFields = [];
        if ($items !== []) {
            foreach ($this->formSchemaGate->check($items) as $i => $verdict) {
                $configVersions[$owners[$i]] = $verdict['configVersion'];
                // FORM-058: where this module's config keeps slot ids, from the schema the gate
                // just passed, so a save never reparses it.
                $fields = SlotFields::of(json_decode($items[$i]['text'], true));
                $slotFields[$owners[$i]] = $fields === [] ? null : $fields;
            }
        }

        // MODULE-043, after the gate: the gate says what is wrong with a schema itself, and this
        // is only about a well-formed element name the distribution does not supply.
        foreach ($schemas as [$file, $module]) {
            self::assertSuppliedElements($file, $module);
        }

        // AUTHORING-004: the tag set is the descriptor's own list, which the install's hashes cover.
        foreach ($modules as $m => $module) {
            $tags[$m] = $module->authoringElements;
            sort($tags[$m]);
        }

        return array_map(
            fn (int $m) => $modules[$m]->withChecks($configVersions[$m] ?? null, $tags[$m], $tokens[$m] ?? null, $slotFields[$m] ?? null),
            array_keys($modules),
        );
    }

    /**
     * MODULE-043: every element a form schema names for a custom field is one the descriptor's
     * `authoring.elements` holds. A schema that is not readable here is left to the form schema
     * gate, which refuses it with its own reasons.
     *
     * @throws InstallRefused naming the file, the field's pointer and the tag
     */
    private static function assertSuppliedElements(VerifiedFile $file, VerifiedModule $module): void
    {
        $schema = json_decode($file->bytes, true, 128);
        if (! is_array($schema)) {
            return;
        }
        $walk = function (mixed $node, string $pointer, int $depth) use (&$walk, $file, $module): void {
            if (! is_array($node) || array_is_list($node) || $depth > 64) {
                return;
            }
            $annotation = $node['x-grout'] ?? null;
            if (is_array($annotation) && array_key_exists('element', $annotation)) {
                $tag = $annotation['element'];
                if (! is_string($tag) || ! in_array($tag, $module->authoringElements, true)) {
                    throw InstallRefused::atPointer(
                        $file->sourcePath, $module->path, 'MODULE-043', "{$pointer}/x-grout/element",
                        (is_string($tag) ? "\"{$tag}\"" : 'this element').' is not one the descriptor\'s authoring.elements supplies'
                        .($module->authoringElements === [] ? ' (the descriptor has no "authoring" member)' : ''),
                    );
                }
            }
            // Every position a subschema can sit in, as the form schema gate walks them. Data
            // positions (`default`, `const`, `enum`, `examples`) are not among them.
            $escape = fn (string|int $key) => str_replace(['~', '/'], ['~0', '~1'], (string) $key);
            foreach (Vocabulary::SUBSCHEMA_POSITIONS['map'] as $map) {
                if (isset($node[$map]) && is_array($node[$map])) {
                    foreach ($node[$map] as $key => $child) {
                        $walk($child, "{$pointer}/{$map}/".$escape($key), $depth + 1);
                    }
                }
            }
            foreach (Vocabulary::SUBSCHEMA_POSITIONS['array'] as $list) {
                if (isset($node[$list]) && is_array($node[$list])) {
                    foreach ($node[$list] as $i => $child) {
                        $walk($child, "{$pointer}/{$list}/{$i}", $depth + 1);
                    }
                }
            }
            foreach (Vocabulary::SUBSCHEMA_POSITIONS['single'] as $one) {
                if (isset($node[$one])) {
                    $walk($node[$one], "{$pointer}/{$one}", $depth + 1);
                }
            }
        };
        $walk($schema, '', 0);
    }

    /**
     * FORM-028: one flat key-to-string JSON catalog. Decoded in OBJECT mode, so `{"0":"z"}` stays
     * an object and is never taken for a list.
     *
     * @throws InstallRefused naming the file, FORM-028 and the pointer of the first offending key
     */
    private static function checkCatalog(VerifiedFile $file, string $module): void
    {
        try {
            $catalog = json_decode($file->bytes, false, 64, JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            throw InstallRefused::atPointer($file->sourcePath, $module, 'FORM-028', '', "not valid JSON: {$e->getMessage()}");
        }

        if (! $catalog instanceof stdClass) {
            throw InstallRefused::atPointer($file->sourcePath, $module, 'FORM-028', '', 'a catalog must be a flat JSON object mapping each key to a string');
        }

        foreach (get_object_vars($catalog) as $key => $value) {
            if (! is_string($value)) {
                throw InstallRefused::atPointer(
                    $file->sourcePath, $module, 'FORM-028', InstallRefused::pointer((string) $key),
                    'every catalog value must be a string (a flat key-to-string map)',
                );
            }
        }
    }

    /**
     * Hash every byte string against the integrity the distribution pins, before anything is
     * placed. A value the distribution does not pin is recorded as sha256 instead.
     *
     * @throws InstallRefused
     */
    private function verify(DistributionModule $module): VerifiedModule
    {
        $descriptor = $module->descriptor;
        $path = $this->widgetsDir().'/'.basename($descriptor->module);
        if (preg_match(self::SAFE_FILENAME, basename($path)) !== 1) {
            throw new InstallRefused(
                "Module \"{$descriptor->name}\": \"{$descriptor->module}\" must be a plain .js file name."
            );
        }

        $this->assertDistributionShape($module);

        $sha256 = hash('sha256', $module->moduleBytes);
        $integrity = $module->moduleIntegrity;
        if ($integrity !== null && ! $integrity->matchesBytes($module->moduleBytes)) {
            throw new IntegrityMismatch(
                $path, "{$module->sourceLabel}: {$descriptor->module}", $integrity, Integrity::ofBytes($module->moduleBytes, $integrity->algorithm),
            );
        }

        $files = array_map(fn (DistributionFile $file) => $this->verifyFile($module, $path, $file), $module->files);

        return new VerifiedModule(
            name: $descriptor->name, path: $path,
            integrity: $integrity ?? new Integrity(HashAlgorithm::Sha256, $sha256),
            title: $descriptor->title, bytes: $module->moduleBytes, recordedOnly: $integrity === null,
            servedPath: self::servedPath($path, $sha256), sha256: $sha256, files: $files,
            externals: $descriptor->externals, archiveIntegrity: $module->archiveIntegrity, version: $module->version,
            sourcePath: $descriptor->module, origin: $module->origin,
            authoringElements: $descriptor->authoringElements,
        );
    }

    /** @throws InstallRefused */
    private function verifyFile(DistributionModule $module, string $modulePath, DistributionFile $file): VerifiedFile
    {
        $label = $file->label($modulePath);
        // Every file here is one the authoring route serves, and it serves no more than this.
        // Refused now, by name, rather than installed and then never able to reach an editor.
        if (strlen($file->bytes) > AuthoringFiles::MAX_BYTES) {
            throw new InstallRefused(
                "{$label} is ".strlen($file->bytes).' bytes, over the '.AuthoringFiles::MAX_BYTES
                .'-byte limit for a file this host serves to the editor.'
            );
        }
        $sha256 = hash('sha256', $file->bytes);

        if ($file->integrity !== null && ! $file->integrity->matchesBytes($file->bytes)) {
            throw new IntegrityMismatch(
                $label, "{$module->sourceLabel}: {$file->path}", $file->integrity,
                Integrity::ofBytes($file->bytes, $file->integrity->algorithm),
                $file->role->hashRequirement(),
            );
        }

        return new VerifiedFile(
            role: $file->role,
            locale: $file->locale,
            integrity: $file->integrity ?? new Integrity(HashAlgorithm::Sha256, $sha256),
            sha256: $sha256,
            sourcePath: $file->path,
            storedPath: substr($sha256, 0, 16).'/'.$file->role->storedName($file->locale),
            bytes: $file->bytes,
            recordedOnly: $file->integrity === null,
        );
    }

    /**
     * The per-module rules that need no hashing: every catalog locale is a plain language tag,
     * and a module has at most one element manifest, one form schema and one migrations entry,
     * and at most one catalog per locale. A Descriptor already holds these; a Distribution is
     * built by readers, so the installer does not rely on it.
     *
     * @throws InstallRefused
     */
    private function assertDistributionShape(DistributionModule $module): void
    {
        $modulePath = $this->widgetsDir().'/'.basename($module->descriptor->module);
        $seen = [];
        foreach ($module->files as $file) {
            if ($file->role === FileRole::Catalog && preg_match(self::LOCALE, $file->locale) !== 1) {
                throw new InstallRefused(
                    "Module \"{$modulePath}\": catalog {$file->path} has locale ".self::show($file->locale).', which is not a '
                    .'language tag this host stores: a lowercase language of 2 or 3 letters, then optional "-" subtags '
                    .'of up to 8 letters or digits (e.g. en, pt-BR).'
                );
            }

            $key = "{$file->role->value} {$file->locale}";
            if (isset($seen[$key])) {
                throw new InstallRefused("Module \"{$modulePath}\" lists more than one ".(
                    $file->role === FileRole::Catalog ? "catalog for locale \"{$file->locale}\"" : $file->role->value
                )." ({$seen[$key]} and {$file->path}).");
            }
            $seen[$key] = $file->path;
        }
    }

    private static function show(string $value): string
    {
        return (string) json_encode($value, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    }

    /**
     * Place every module at its served path, then record them together. On any failure,
     * remove only what this run created.
     *
     * @param  list<VerifiedModule>  $modules
     * @return list<InstalledModule>
     */
    private function commit(array $modules): array
    {
        $moduleDisk = (string) $this->config['module_disk'];
        $staging = (string) $this->config['staging'];

        // What each put() made, kept per served path: names are content-addressed, so another
        // install may use the same file, and a rollback must be able to leave that one alone.
        $created = ['modules' => [], 'authoring' => []];
        $moduleFiles = null;
        $authoringFiles = null;

        try {
            $moduleFiles = $this->placements->for($moduleDisk, (string) $this->config['module_prefix'], $staging);
            $authoringFiles = $this->placements->for((string) $this->config['authoring_disk'], (string) $this->config['authoring_prefix'], $staging);

            foreach ($modules as $module) {
                $created['modules'][$module->servedPath] ??= [];
                $moduleFiles->put($module->servedPath, $module->bytes, $module->sha256, $created['modules'][$module->servedPath]);

                foreach ($module->files as $file) {
                    $created['authoring'][$file->storedPath] ??= [];
                    $authoringFiles->put($file->storedPath, $file->bytes, $file->sha256, $created['authoring'][$file->storedPath]);
                }
            }

            try {
                return $this->record($modules, $moduleDisk);
            } catch (UniqueConstraintViolationException $e) {
                // The early check saw a free slot and a concurrent install took it. The
                // transaction has rolled back, so the slot's holder is committed and can be named.
                foreach ($modules as $module) {
                    $this->assertSlot($module);
                }
                throw new InstallRefused(
                    'Another install recorded one of these widgets at the same moment. Run this install again. (MODULE-038)', 0, $e,
                );
            }
        } catch (Throwable $e) {
            $this->rollBack($moduleFiles, $created['modules'], 'served_path', InstalledModule::class);
            $this->rollBack($authoringFiles, $created['authoring'], 'stored_path', InstalledModuleFile::class);

            throw $e;
        }
    }

    /**
     * Remove what this run created, except a file a committed row now points at: another install
     * of the same bytes may have recorded it between this run's write and its failure.
     *
     * @param  array<string, array<string, mixed>>  $created  by path, as each put() recorded it
     * @param  class-string<\Illuminate\Database\Eloquent\Model>  $model
     */
    private function rollBack(?Placement $placement, array $created, string $column, string $model): void
    {
        if ($placement === null) {
            return;
        }

        try {
            $held = $created === [] ? [] : $model::whereIn($column, array_keys($created))->pluck($column)->all();
        } catch (Throwable) {
            return; // can't tell what is in use: leave the files, an orphan is harmless
        }

        foreach ($created as $path => $record) {
            if (! in_array((string) $path, $held, true)) {
                $placement->remove($record);
            }
        }
    }

    /**
     * @param  list<VerifiedModule>  $modules
     * @return list<InstalledModule>
     */
    private function record(array $modules, string $moduleDisk): array
    {
        return DB::transaction(function () use ($modules, $moduleDisk) {
            $rows = [];
            foreach ($modules as $module) {
                // Rows of this name and of this path are locked first, so two installs racing for the
                // same name or path queue here instead of both passing the check below. The unique
                // path index this replaced was the old backstop; a version may now share a path.
                InstalledModule::where('name', $module->name)->orWhere('path', $module->path)->lockForUpdate()->get();
                $this->assertSlot($module);

                // One row per (name, bytes). New bytes add a version and the old one stays installed,
                // so content pinned to its hash keeps rendering it. Bytes seen before reuse their row.
                $row = InstalledModule::firstOrNew(['name' => $module->name, 'integrity' => (string) $module->integrity]);
                $row->fill([
                        'is_current' => true,
                        'disk' => $moduleDisk,
                        'path' => $module->path,
                        'source' => $module->sourcePath,
                        'title' => $module->title,
                        'served_path' => $module->servedPath,
                        'externals' => $module->externals,
                        'archive_integrity' => $module->archiveIntegrity,
                        'version' => $module->version,
                        'config_version' => $module->configVersion,
                        'slot_fields' => $module->slotFields,
                        'custom_field_tags' => $module->customFieldTags,
                        'tokens' => $module->tokens,
                        'origin_registry' => $module->origin?->registry,
                        'origin_package' => $module->origin?->package,
                    ]);
                $row->save();
                InstalledModule::where('name', $module->name)->where('id', '!=', $row->id)->update(['is_current' => false]);

                // Exactly what this install verified. Old stored files stay on disk, as a
                // module's old digests do.
                $row->files()->delete();
                foreach ($module->files as $file) {
                    $row->files()->create([
                        'role' => $file->role,
                        'locale' => $file->locale,
                        'integrity' => $file->integrity,
                        'stored_path' => $file->storedPath,
                        'source_path' => $file->sourcePath,
                    ]);
                }
                $rows[] = $row;
            }

            return $rows;
        });
    }
}
