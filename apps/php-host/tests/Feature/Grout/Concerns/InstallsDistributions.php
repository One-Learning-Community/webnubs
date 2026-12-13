<?php

namespace Tests\Feature\Grout\Concerns;

use App\Models\ContentInstance;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\File;
use Tests\Feature\Grout\InstallCommandTest;

/**
 * Temp roots for installing widget distributions, as InstallCommandTest does for modules: one
 * base under sys_get_temp_dir() holding `source/` (the distribution directory, `--from`),
 * `public/`, `staging/` and `authoring/`, removed in tearDown. The registry's two disks and its
 * staging folder (config/webnubs.php) are pointed at those roots, and the install gate is the REAL
 * one (node, the workspace's @webnubs/form-schema).
 *
 * The module folder prefix is emptied, so what is placed sits at `public/widgets/<hex16>/<file>`.
 * InstallCommandTest keeps the real `grout` prefix and pins the host's own layout.
 */
trait InstallsDistributions
{
    protected string $base;

    protected string $source;

    protected string $publicRoot;

    protected string $staging;

    protected string $authoring;

    protected function setUpDistributionRoots(string $modulePrefix = ''): void
    {
        $this->base = sys_get_temp_dir().'/grout-dist-'.bin2hex(random_bytes(4));
        $this->source = "{$this->base}/source";
        $this->publicRoot = "{$this->base}/public";
        $this->staging = "{$this->base}/staging";
        $this->authoring = "{$this->base}/authoring";
        File::ensureDirectoryExists($this->source);

        config([
            'filesystems.disks.grout_public.root' => $this->publicRoot,
            'filesystems.disks.grout_authoring.root' => $this->authoring,
            'webnubs.registry.module_prefix' => $modulePrefix,
            'webnubs.registry.staging' => $this->staging,
        ]);
    }

    protected function tearDownDistributionRoots(): void
    {
        File::deleteDirectory($this->base);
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

    /** Write $bytes at $relative inside the source directory (or $root) and return them. */
    protected function write(string $relative, string $bytes, ?string $root = null): string
    {
        $path = ($root ?? $this->source).'/'.$relative;
        File::ensureDirectoryExists(dirname($path));
        file_put_contents($path, $bytes);

        return $bytes;
    }

    /** SRI of the CURRENT bytes of $relative in the source directory. */
    protected function sri(string $relative, string $algorithm = 'sha256'): string
    {
        return "{$algorithm}-".hash_file($algorithm, "{$this->source}/{$relative}");
    }

    /** @return array<string, mixed> one file of a module entry, pinned to the current bytes unless $integrity is given */
    protected function file(string $role, string $path, ?string $integrity = null, ?string $locale = null): array
    {
        return [
            'role' => $role,
            ...($locale === null ? [] : ['locale' => $locale]),
            'path' => $path,
            'integrity' => $integrity ?? $this->sri($path),
        ];
    }

    /**
     * @param  list<array<string, mixed>>  $files  from file()
     * @return array<string, mixed> one listed manifest entry: a descriptor whose every path is `{path, integrity}`
     */
    protected function module(string $path, ?string $source, array $files = [], ?string $integrity = null): array
    {
        $entry = [
            'descriptorVersion' => 1,
            'name' => 'test-'.basename($path, '.js'),
            'title' => basename($path),
            'module' => [
                'path' => $source ?? basename($path),
                'integrity' => $integrity ?? $this->sri($source ?? basename($path)),
            ],
            'externals' => [],
        ];

        $members = ['element-manifest' => 'elementManifest', 'form-schema' => 'formSchema', 'migrations' => 'migrations'];
        foreach ($files as $file) {
            $listed = ['path' => $file['path'], 'integrity' => $file['integrity']];
            if ($file['role'] === 'catalog') {
                $entry['catalogs'][$file['locale']] = $listed;
            } else {
                $entry[$members[$file['role']]] = $listed;
            }
        }

        return $entry;
    }

    /** Write a manifest OUTSIDE the source directory and return its path. */
    protected function manifest(array $modules, string $name = 'manifest.json'): string
    {
        $path = "{$this->base}/{$name}";
        file_put_contents($path, json_encode(['modules' => $modules], JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT));

        return $path;
    }

    /** @return array{int, string} exit code and combined output of `webnubs:install <from> ...$options` */
    protected function install(array $options, ?string $from = null): array
    {
        $exit = Artisan::call('webnubs:install', ['from' => $from ?? $this->source, ...$options]);

        return [$exit, Artisan::output()];
    }

    /** @return array{int, string} exit code and output of `webnubs:manifest ...$paths` */
    protected function export(array $paths = []): array
    {
        $exit = Artisan::call('webnubs:manifest', ['paths' => $paths]);

        return [$exit, Artisan::output()];
    }

    protected function createContent(string $publicId, array $widgets): ContentInstance
    {
        return ContentInstance::create([
            'public_id' => $publicId,
            'title' => $publicId,
            'schema_version' => 1,
            'widgets' => $widgets,
        ]);
    }

    /** @return array<mixed> the page's grout-data */
    protected function groutData(string $html): array
    {
        preg_match('/<script type="application\/json" id="grout-data">(.*?)<\/script>/s', $html, $m);

        return json_decode($m[1] ?? 'null', true, flags: JSON_THROW_ON_ERROR);
    }

    protected function assertNothingInstalled(): void
    {
        $this->assertDatabaseCount('webnubs_installed_modules', 0);
        $this->assertDatabaseCount('webnubs_installed_module_files', 0);
        $this->assertSame([], self::entriesUnder($this->publicRoot), 'public root');
        $this->assertSame([], self::entriesUnder($this->authoring), 'authoring root');
        $this->assertSame([], self::entriesUnder($this->staging), 'staging');
    }

    /** @return list<string> */
    protected static function entriesUnder(string $dir): array
    {
        return InstallCommandTest::entriesUnder($dir);
    }
}
