<?php

namespace App\Grout\Installer;

use App\Grout\Integrity\Integrity;
use InvalidArgumentException;
use JsonException;

/**
 * What an install is checked against.
 *
 * THIS SHAPE IS NOT NORMATIVE. No document in spec/protocol/ defines what a
 * manifest is — INTEGRITY-008/009 constrain what one may record and
 * INTEGRITY-001 obliges a host to verify against one, while its shape is
 * unwritten, which is a known gap in the specification. This is the
 * minimum that makes the three requirements checkable:
 *
 *   { "modules": [ { "path": "widgets/webnubs-widget-mcq.js",
 *                    "integrity": "sha256-<hex>",
 *                    "title": "Multiple choice question" } ] }
 *
 * A module entry may also carry a widget DISTRIBUTION's other files, grouped under it:
 *
 *   "role":   optional, and if present exactly "module"
 *   "source": optional, the module's path inside `--from`; default basename(path)
 *   "files":  optional, a list of { "role", "path", "integrity", "locale"? } where role is one
 *             of FileRole's values, path is relative to `--from`, and locale is required for a
 *             catalog and refused for any other role
 *
 * A module-only manifest is unchanged by that, so every manifest valid before stays valid.
 */
final readonly class Manifest
{
    /** @param list<ManifestEntry> $entries */
    private function __construct(
        public array $entries,
        public bool $verifies,
    ) {}

    public static function fromFile(string $file): self
    {
        if (! is_file($file)) {
            throw new InstallRefused("No manifest at \"{$file}\".");
        }

        try {
            $data = json_decode((string) file_get_contents($file), true, flags: JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            throw new InstallRefused("The manifest at \"{$file}\" is not JSON: {$e->getMessage()}", previous: $e);
        }

        return self::fromArray(is_array($data) ? $data : []);
    }

    /** @param array<mixed> $data */
    public static function fromArray(array $data): self
    {
        if (! isset($data['modules']) || ! is_array($data['modules'])) {
            throw new InstallRefused('The manifest carries no "modules" array.');
        }

        $entries = [];
        foreach ($data['modules'] as $module) {
            if (! is_array($module) || ! isset($module['path'], $module['integrity'])) {
                throw new InstallRefused('Every manifest module needs a "path" and an "integrity".');
            }

            $path = (string) $module['path'];

            try {
                $integrity = Integrity::parse((string) $module['integrity']);
            } catch (InvalidArgumentException $e) {
                throw InstallRefused::forModule($path, $e);
            }

            if (array_key_exists('role', $module) && $module['role'] !== 'module') {
                throw new InstallRefused(
                    "Module \"{$path}\": \"role\" is ".self::show($module['role']).'. A module entry\'s role, if given, '
                    .'is "module"; other files belong in its "files" list.'
                );
            }

            if (array_key_exists('source', $module) && ! is_string($module['source'])) {
                throw new InstallRefused("Module \"{$path}\": \"source\" must be a string path relative to --from.");
            }

            $entries[] = new ManifestEntry(
                $path,
                $integrity,
                (string) ($module['title'] ?? basename($path)),
                $module['source'] ?? null,
                self::files($path, $module),
            );
        }

        return new self($entries, verifies: true);
    }

    /**
     * @param  array<mixed>  $module
     * @return list<DistributionFile>
     */
    private static function files(string $path, array $module): array
    {
        if (! array_key_exists('files', $module)) {
            return [];
        }

        if (! is_array($module['files']) || ! array_is_list($module['files'])) {
            throw new InstallRefused("Module \"{$path}\": \"files\" must be a list.");
        }

        $files = [];
        foreach ($module['files'] as $i => $file) {
            $at = "Module \"{$path}\": files[{$i}]";

            if (! is_array($file) || array_is_list($file) && $file !== []) {
                throw new InstallRefused("{$at} must be an object.");
            }
            foreach (['role', 'path', 'integrity'] as $key) {
                if (! isset($file[$key]) || ! is_string($file[$key])) {
                    throw new InstallRefused("{$at} needs a string \"{$key}\".");
                }
            }

            $role = FileRole::tryFrom($file['role']) ?? throw new InstallRefused(
                "{$at}: role \"{$file['role']}\" is not a role this host installs (".implode(', ', FileRole::values()).').'
            );

            try {
                $integrity = Integrity::parse($file['integrity']);
            } catch (InvalidArgumentException $e) {
                throw new InstallRefused("{$at} ({$file['path']}): {$e->getMessage()}", previous: $e);
            }

            if ($role === FileRole::Catalog) {
                if (! isset($file['locale']) || ! is_string($file['locale'])) {
                    throw new InstallRefused("{$at} ({$file['path']}): a catalog needs a string \"locale\".");
                }
                $locale = $file['locale'];
            } else {
                if (array_key_exists('locale', $file)) {
                    throw new InstallRefused("{$at} ({$file['path']}): only a catalog carries a \"locale\", not a {$role->value}.");
                }
                $locale = '';
            }

            $files[] = new DistributionFile($role, $file['path'], $integrity, $locale);
        }

        return $files;
    }

    private static function show(mixed $value): string
    {
        return is_string($value) ? "\"{$value}\"" : (string) json_encode($value);
    }

    /**
     * Bootstrap without a manifest: the module and any files are taken as-is and their digests
     * RECORDED, not CHECKED. This discharges none of INTEGRITY-001/002/003 (nor FORM-002,
     * FORM-029, AUTHORING-004 or MIGRATE-010 for the files) and says so wherever it is used.
     *
     * The layout is only ever what the administrator named; nothing is inferred:
     *  - with $module (relative to $sourceDir), exactly that one module, logical path
     *    `{widgetsDir}/basename($module)`, its source recorded as given;
     *  - without it, every *.js directly in $sourceDir, as before. Files belong to one module, so
     *    with files present that must be exactly one, or the install is refused.
     *
     * @param  list<DistributionFile>  $files  from the command's flags, each with a null integrity
     */
    public static function trustOnFirstInstall(string $sourceDir, string $widgetsDir, ?string $module = null, array $files = []): self
    {
        if ($module !== null) {
            return new self([
                new ManifestEntry("{$widgetsDir}/".basename($module), null, basename($module), $module, $files),
            ], verifies: false);
        }

        $entries = array_map(
            fn (string $file) => new ManifestEntry("{$widgetsDir}/".basename($file), null, basename($file)),
            glob(rtrim($sourceDir, '/').'/*.js') ?: [],
        );

        if ($files !== []) {
            if (count($entries) !== 1) {
                throw new InstallRefused(
                    'The file flags describe ONE module\'s distribution, but "'.$sourceDir.'" holds '.count($entries)
                    .' *.js files directly in it. Name the module with --module.'
                );
            }
            $entries = [new ManifestEntry($entries[0]->path, null, $entries[0]->title, null, $files)];
        }

        return new self($entries, verifies: false);
    }
}
