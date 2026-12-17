<?php

namespace WebNubs\Laravel\Delivery\Prebuilt;

use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Throwable;
use WebNubs\Laravel\Delivery\ExternalsCheck;
use WebNubs\Laravel\Delivery\Prebuilt\Models\PrebuiltSetRecord;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Integrity\MalformedIntegrity;
use WebNubs\Laravel\Integrity\UnsupportedHashAlgorithm;
use WebNubs\Laravel\Registry\Archive\ArchiveReader;
use WebNubs\Laravel\Registry\InstallRefused;
use WebNubs\Laravel\Registry\Placement\Placement;
use WebNubs\Laravel\Registry\Placement\PlacementFactory;

/**
 * Installs a prebuilt runtime or player: verify, check, place, activate.
 *
 *  1. Every listed file is hashed against the manifest's sha384, a listed file that is missing and
 *     a `.js` file the manifest does not list are refused, and the tree digest over every file of
 *     the set, source maps included and the manifest left out, is recomputed and compared with
 *     `build`. The digest is what holds the unlisted files.
 *  2. The activation checks run (ExternalsCheck): a player must read this host's data format and
 *     both sets must be supplied what they need.
 *  3. The files are placed, write-once, at `<module_prefix>/<runtime_dir|player_dir>/<build>/` on
 *     the registry's module disk, the same placement widget modules use.
 *  4. The set becomes the only active row of its kind, in one transaction.
 *
 * Nothing before step 4 touches the active set, so a refusal leaves it as it was. A build that
 * is already active is verified and left alone: no file is rewritten, though a file whose
 * stored type is not the one its extension names gets the same bytes back with that type.
 */
final class PrebuiltSet
{
    /**
     * @param  array<string, mixed>  $config  `config('webnubs.registry')`
     */
    public function __construct(
        private readonly PlacementFactory $placements,
        private readonly ExternalsCheck $externals,
        private readonly ActiveSets $active,
        private readonly array $config,
    ) {}

    /**
     * The tarball `pnpm pack` makes: `package/dist/<set>`.
     *
     * @throws InstallRefused
     */
    public function installArchive(SetKind $kind, string $bytes, string $integrity): PrebuiltSetRecord
    {
        try {
            $pin = Integrity::parse($integrity);
        } catch (MalformedIntegrity $e) {
            throw new PrebuiltSetRefused(InstallRefused::line('the integrity value', 'this install', 'INTEGRITY-014', '', $e->getMessage()), 0, $e);
        } catch (UnsupportedHashAlgorithm $e) {
            throw new PrebuiltSetRefused(InstallRefused::line('the integrity value', 'this install', 'INTEGRITY-003', '', $e->getMessage()), 0, $e);
        }

        $all = ArchiveReader::files($bytes, $pin, (int) $this->config['max_archive_bytes'], (int) $this->config['max_entry_bytes']);

        $files = [];
        foreach ($all as $path => $content) {
            if (str_starts_with($path, 'dist/')) {
                $files[substr($path, 5)] = $content;
            }
        }
        if (! isset($files[$kind->manifestFile()])) {
            throw new PrebuiltSetRefused("The archive has no dist/{$kind->manifestFile()}. Pass the package tarball `pnpm pack` makes.");
        }

        return $this->install($kind, $files);
    }

    /** @throws InstallRefused */
    public function installFolder(SetKind $kind, string $dir): PrebuiltSetRecord
    {
        if (! is_dir($dir)) {
            throw new PrebuiltSetRefused("No directory at \"{$dir}\".");
        }

        return $this->install($kind, self::readFolder(rtrim($dir, '/'), ''));
    }

    /**
     * An installed npm package folder, such as node_modules/@webnubs/host-runtime: its `dist/`,
     * installed as a folder is. The files vouch for themselves through the set's own manifest, as in a
     * folder install; `$tree` pins the build (the manifest's tree digest) when the caller knows it.
     *
     * @param  ?string  $tree  the build id the set must have, else nothing is placed
     *
     * @throws InstallRefused
     */
    public function installPackage(SetKind $kind, string $packageDir, ?string $tree = null): PrebuiltSetRecord
    {
        $root = realpath($packageDir); // pnpm's node_modules entries are symlinks into its store
        if ($root === false || ! is_dir($root)) {
            throw new PrebuiltSetRefused("No directory at \"{$packageDir}\".");
        }

        $expected = $kind === SetKind::Runtime ? '@webnubs/host-runtime' : '@webnubs/player';
        $package = is_file("{$root}/package.json") ? json_decode((string) file_get_contents("{$root}/package.json"), true) : null;
        if (! is_array($package)) {
            throw new PrebuiltSetRefused("\"{$packageDir}\" has no readable package.json: pass the installed package folder, {$expected}.");
        }
        if (($package['name'] ?? null) !== $expected) {
            throw new PrebuiltSetRefused("\"{$packageDir}\" is the package ".json_encode($package['name'] ?? null).", not {$expected}.");
        }
        if (! is_file("{$root}/dist/{$kind->manifestFile()}")) {
            throw new PrebuiltSetRefused("{$expected} has no dist/{$kind->manifestFile()}: it was not built, or this is not its installed folder.");
        }

        $record = $this->install($kind, self::readFolder("{$root}/dist", ''), $tree);
        $record->packageVersion = is_string($package['version'] ?? null) ? $package['version'] : null;

        return $record;
    }

    /**
     * @param  array<string, string>  $files  path relative to the set => bytes, the manifest included
     *
     * @throws InstallRefused
     */
    private function install(SetKind $kind, array $files, ?string $tree = null): PrebuiltSetRecord
    {
        $manifest = $this->verify($kind, $files);
        if ($tree !== null && $manifest->build !== $tree) {
            throw new PrebuiltSetRefused("The {$kind->value}'s build is {$manifest->build}, not the {$tree} you pinned. Nothing was installed.");
        }

        $disk = (string) $this->config['module_disk'];
        $prefix = trim((string) $this->config['module_prefix'], '/');
        $relative = "{$kind->dir()}/{$manifest->build}";

        $existing = PrebuiltSetRecord::where('kind', $kind->value)->where('build', $manifest->build)->first();
        if ($existing?->active) {
            // Nothing is rewritten, but a set placed before types were named keeps the type the
            // store guessed (S3 served minified Lit as text/x-java), so each file's type is checked.
            $placement = $this->placements->for($disk, $prefix, (string) $this->config['staging']);
            foreach (array_keys($files) as $path) {
                $placement->correctType("{$relative}/{$path}");
            }
            $existing->outcome = 'unchanged';

            return $existing;
        }

        match ($kind) {
            SetKind::Runtime => $this->externals->assertRuntime($manifest),
            SetKind::Player => $this->externals->assertPlayer($manifest),
        };

        $created = [];
        $placement = null;

        try {
            $placement = $this->placements->for($disk, $prefix, (string) $this->config['staging']);
            ksort($files, SORT_STRING);
            foreach ($files as $path => $bytes) {
                $created[$path] ??= [];
                $placement->put("{$relative}/{$path}", $bytes, hash('sha256', $bytes), $created[$path]);
            }

            $record = $this->activate($kind, $manifest, $disk, ltrim("{$prefix}/{$relative}", '/'), $existing !== null);
        } catch (Throwable $e) {
            $this->removeCreated($placement, $created);
            throw $e;
        }

        $this->active->forget();

        return $record;
    }

    private function activate(SetKind $kind, SetManifest $manifest, string $disk, string $path, bool $known): PrebuiltSetRecord
    {
        // Two installs of one kind must not interleave their deactivate and activate.
        try {
            $record = Cache::lock("webnubs:prebuilt:{$kind->value}", 30)->block(10, fn () => DB::transaction(function () use ($kind, $manifest, $disk, $path) {
                PrebuiltSetRecord::where('kind', $kind->value)->update(['active' => false]);

                $record = PrebuiltSetRecord::firstOrNew(['kind' => $kind->value, 'build' => $manifest->build]);
                $record->fill(['disk' => $disk, 'path' => $path, 'manifest' => $manifest->toArray(), 'active' => true])->save();

                return $record;
            }));
        } catch (LockTimeoutException $e) {
            throw new PrebuiltSetRefused("Another {$kind->value} install is activating right now. Try again in a moment; the active {$kind->value} is unchanged.", 0, $e);
        }
        $record->outcome = $known ? 'activated' : 'installed';

        return $record;
    }

    /**
     * @param  array<string, array<string, mixed>>  $created
     */
    private function removeCreated(?Placement $placement, array $created): void
    {
        if ($placement === null) {
            return;
        }
        foreach ($created as $record) {
            $placement->remove($record);
        }
    }

    /**
     * @param  array<string, string>  $files
     *
     * @throws PrebuiltSetRefused naming the first file that does not match
     */
    private function verify(SetKind $kind, array $files): SetManifest
    {
        $name = $kind->manifestFile();
        if (! isset($files[$name])) {
            throw new PrebuiltSetRefused("The set has no {$name}.");
        }
        $manifest = SetManifest::fromJson($kind, $files[$name]);

        foreach ($manifest->files as $file => $integrity) {
            if (! isset($files[$file])) {
                throw new PrebuiltSetRefused("The {$kind->value} lists {$file} but it is not there.");
            }
            [$algorithm, $expected] = explode('-', $integrity, 2) + [1 => ''];
            if ($algorithm !== 'sha384') {
                throw new PrebuiltSetRefused("The {$kind->value} lists {$file} with a {$algorithm} digest; only sha384 is accepted.");
            }
            if (! hash_equals($expected, base64_encode(hash('sha384', $files[$file], true)))) {
                throw new PrebuiltSetRefused("{$file} does not match the integrity {$name} gives it.");
            }
        }

        foreach (array_keys($files) as $path) {
            if ($path !== $name && str_ends_with($path, '.js') && ! array_key_exists($path, $manifest->files)) {
                throw new PrebuiltSetRefused("{$path} is in the {$kind->value} but {$name} does not list it.");
            }
        }

        $actual = self::treeDigest(array_diff_key($files, [$name => true]));
        if ($actual !== $manifest->build) {
            throw new PrebuiltSetRefused(
                "The {$kind->value}'s files do not match {$name}'s build {$manifest->build} (they digest to {$actual}): a file was added, changed or removed."
            );
        }

        return $manifest;
    }

    /**
     * The first 16 hex of one sha256 over the set. Each file, in `strcmp` order of its `/`-separated
     * path, is fed as `<path> NUL <decimal byte length> NUL <bytes>`. Identical to
     * @webnubs/host-runtime's `build` and to grout-host's RuntimeBuilds::treeDigest.
     *
     * @param  array<string, string>  $files  path => bytes, the manifest left out
     */
    public static function treeDigest(array $files): string
    {
        $paths = array_map('strval', array_keys($files));
        usort($paths, strcmp(...));

        $hash = hash_init('sha256');
        foreach ($paths as $path) {
            hash_update($hash, "{$path}\0".strlen($files[$path])."\0");
            hash_update($hash, $files[$path]);
        }

        return substr(hash_final($hash), 0, 16);
    }

    /**
     * @return array<string, string> path => bytes
     *
     * @throws PrebuiltSetRefused on a symlink or anything that is not a file or directory
     */
    private static function readFolder(string $dir, string $prefix): array
    {
        $entries = @scandir($dir);
        if ($entries === false) {
            throw new PrebuiltSetRefused('Could not read a directory of the set.');
        }

        $files = [];
        foreach ($entries as $entry) {
            if ($entry === '.' || $entry === '..') {
                continue;
            }
            $path = "{$dir}/{$entry}";
            $relative = $prefix === '' ? $entry : "{$prefix}/{$entry}";

            if (is_link($path)) {
                throw new PrebuiltSetRefused("\"{$relative}\" in the set is a symlink; a set is regular files only.");
            } elseif (is_dir($path)) {
                $files += self::readFolder($path, $relative);
            } elseif (is_file($path)) {
                $bytes = @file_get_contents($path);
                if ($bytes === false) {
                    throw new PrebuiltSetRefused("Could not read \"{$relative}\" in the set.");
                }
                $files[$relative] = $bytes;
            } else {
                throw new PrebuiltSetRefused("\"{$relative}\" in the set is not a regular file.");
            }
        }

        return $files;
    }
}
