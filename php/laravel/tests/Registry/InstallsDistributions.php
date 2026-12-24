<?php

namespace Tests\Registry;

use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use League\Flysystem\Filesystem;
use League\Flysystem\InMemory\InMemoryFilesystemAdapter;
use WebNubs\Laravel\Registry\Distribution\Descriptor;
use WebNubs\Laravel\Registry\Distribution\ListedManifest;
use WebNubs\Laravel\Registry\FolderReader;
use WebNubs\Laravel\Registry\Installer;

/**
 * Temp roots for installing widget distributions from a folder: one base under
 * sys_get_temp_dir() holding `source/` (the distribution folder), `public/` (the module disk),
 * `private/` (the authoring disk) and `staging/`, removed in tearDown. The package's registry
 * config points at them through two local disks.
 */
trait InstallsDistributions
{
    protected string $base;

    protected string $source;

    protected string $publicRoot;

    protected string $privateRoot;

    protected string $staging;

    protected function setUpDistributionRoots(): void
    {
        $this->base = sys_get_temp_dir().'/webnubs-dist-'.bin2hex(random_bytes(4));
        $this->source = "{$this->base}/source";
        $this->publicRoot = "{$this->base}/public";
        $this->privateRoot = "{$this->base}/private";
        $this->staging = "{$this->base}/staging";
        File::ensureDirectoryExists($this->source);
        File::ensureDirectoryExists($this->publicRoot);
        File::ensureDirectoryExists($this->privateRoot);

        config([
            'filesystems.disks.wn' => ['driver' => 'local', 'root' => $this->publicRoot],
            'filesystems.disks.wn_private' => ['driver' => 'local', 'root' => $this->privateRoot],
            'webnubs.registry.module_disk' => 'wn',
            'webnubs.registry.module_prefix' => 'grout',
            'webnubs.registry.authoring_disk' => 'wn_private',
            'webnubs.registry.authoring_prefix' => 'authoring',
            'webnubs.registry.staging' => $this->staging,
        ]);
    }

    /** Register a disk named $name backed by an in-memory Flysystem adapter. */
    protected function useMemoryDisk(string $name): void
    {
        Storage::extend('memory', fn ($app, array $config) => new FilesystemAdapter(
            new Filesystem($adapter = new InMemoryFilesystemAdapter),
            $adapter,
            $config,
        ));
        config(["filesystems.disks.{$name}" => ['driver' => 'memory']]);
        Storage::forgetDisk($name);
    }

    protected function tearDownDistributionRoots(): void
    {
        if (is_dir($this->staging)) {
            chmod($this->staging, 0o755);
        }
        File::deleteDirectory($this->base);
    }

    protected function installer(): Installer
    {
        return $this->app->make(Installer::class);
    }

    /** A minimal valid form schema at $configVersion, with one x-grout-annotated string property. */
    protected static function schemaJson(int $configVersion, array $extra = []): string
    {
        return json_encode([
            '$schema' => 'https://json-schema.org/draft/2020-12/schema',
            'configVersion' => $configVersion,
            'type' => 'object',
            'properties' => ['a' => ['type' => 'string', 'x-grout' => ['label' => 'a.label', 'field' => 'string']]],
            ...$extra,
        ], JSON_UNESCAPED_SLASHES);
    }

    /** Write $bytes at $relative inside the source folder (or $root) and return them. */
    protected function write(string $relative, string $bytes, ?string $root = null): string
    {
        $path = ($root ?? $this->source).'/'.$relative;
        File::ensureDirectoryExists(dirname($path));
        file_put_contents($path, $bytes);

        return $bytes;
    }

    /** SRI of the CURRENT bytes of $relative in the source folder, in hex. */
    protected function sri(string $relative, string $algorithm = 'sha256'): string
    {
        return "{$algorithm}-".hash_file($algorithm, "{$this->source}/{$relative}");
    }

    /**
     * A descriptor as a document gives it: bare paths.
     *
     * @param  array<string, mixed>  $extra  members to add or replace
     * @return array<string, mixed>
     */
    protected static function descriptor(string $name = '@acme/w', string $module = 'w.js', array $extra = []): array
    {
        return [
            'descriptorVersion' => 1, 'name' => $name, 'title' => "Title of {$name}",
            'module' => $module, 'externals' => [], ...$extra,
        ];
    }

    /**
     * The same descriptors as a listed manifest, each file pinned to its CURRENT bytes unless
     * $override gives another integrity for its path.
     *
     * @param  list<array<string, mixed>>  $descriptors
     * @param  array<string, string>  $override  path => integrity
     */
    protected function listed(array $descriptors, array $override = []): ListedManifest
    {
        $pin = fn (string $path) => ['path' => $path, 'integrity' => $override[$path] ?? $this->sri($path)];
        $modules = array_map(function (array $d) use ($pin) {
            foreach (['module', 'elementManifest', 'formSchema', 'migrations'] as $key) {
                if (isset($d[$key])) {
                    $d[$key] = $pin($d[$key]);
                }
            }
            foreach ($d['catalogs'] ?? [] as $locale => $path) {
                $d['catalogs'][$locale] = $pin($path);
            }
            if (isset($d['authoring']['module'])) {
                $d['authoring']['module'] = $pin($d['authoring']['module']);
            }

            return $d;
        }, $descriptors);

        return ListedManifest::fromJson(json_encode(['modules' => $modules], JSON_UNESCAPED_SLASHES));
    }

    /** @param list<array<string, mixed>> $descriptors  verified install from the source folder */
    protected function installListed(array $descriptors, array $override = []): array
    {
        return $this->installer()->install(FolderReader::read($this->source, $this->listed($descriptors, $override)));
    }

    /** @param array<string, mixed> $descriptor  trust-on-first-install from the source folder */
    protected function installTrusting(array $descriptor): array
    {
        return $this->installer()->install(FolderReader::trust($this->source, Descriptor::fromJson(json_encode($descriptor))));
    }

    protected function assertNothingInstalled(): void
    {
        $this->assertSame(0, \WebNubs\Laravel\Registry\Models\InstalledModule::count());
        $this->assertSame(0, \WebNubs\Laravel\Registry\Models\InstalledModuleFile::count());
        $this->assertSame([], self::entriesUnder($this->publicRoot), 'module disk');
        $this->assertSame([], self::entriesUnder($this->privateRoot), 'authoring disk');
        $this->assertSame([], self::entriesUnder($this->staging), 'staging');
    }

    /** @return list<string> every file and directory under $dir, relative, dotfiles included */
    protected static function entriesUnder(string $dir): array
    {
        if (! is_dir($dir)) {
            return [];
        }
        $entries = [];
        $it = new \RecursiveIteratorIterator(
            new \RecursiveDirectoryIterator($dir, \FilesystemIterator::SKIP_DOTS),
            \RecursiveIteratorIterator::SELF_FIRST,
        );
        foreach ($it as $path => $info) {
            $entries[] = substr($path, strlen($dir) + 1);
        }
        sort($entries);

        return $entries;
    }

    /**
     * A Custom Elements Manifest with the widget's own class declared as a custom element (a
     * `tagName`, but no definition export) and, in a second module, one
     * `custom-element-definition` export per name in $definitions.
     *
     * @param  list<string>  $definitions
     */
    protected static function elementManifest(array $definitions = []): string
    {
        return json_encode([
            'schemaVersion' => '1.0.0',
            'modules' => [
                [
                    'kind' => 'javascript-module',
                    'path' => 'src/w.js',
                    'declarations' => [['kind' => 'class', 'name' => 'W', 'customElement' => true, 'tagName' => 'acme-w']],
                    'exports' => [['kind' => 'js', 'name' => 'W', 'declaration' => ['name' => 'W', 'module' => 'src/w.js']]],
                ],
                [
                    'kind' => 'javascript-module',
                    'path' => 'src/fields.js',
                    'declarations' => [['kind' => 'class', 'name' => 'Picker', 'customElement' => true]],
                    'exports' => [
                        ['kind' => 'js', 'name' => 'Picker', 'declaration' => ['name' => 'Picker', 'module' => 'src/fields.js']],
                        ...array_map(fn (string $name) => [
                            'kind' => 'custom-element-definition',
                            'name' => $name,
                            'declaration' => ['name' => 'Picker', 'module' => 'src/fields.js'],
                        ], $definitions),
                    ],
                ],
            ],
        ], JSON_UNESCAPED_SLASHES);
    }
}
