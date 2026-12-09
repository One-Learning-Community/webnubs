<?php

namespace Tests\Feature\Grout\Concerns;

use App\Grout\Installer\FormSchemaGate;
use App\Grout\Installer\ModuleInstaller;
use App\Models\ContentInstance;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\File;
use Tests\Feature\Grout\InstallCommandTest;

/**
 * Temp roots for installing widget distributions, as InstallCommandTest does for modules: one
 * base under sys_get_temp_dir() holding `source/` (the distribution directory, `--from`),
 * `public/`, `staging/` and `authoring/`, removed in tearDown. ModuleInstaller is bound to those
 * roots with the REAL form schema gate (node, the workspace's @webnubs/form-schema).
 */
trait InstallsDistributions
{
    protected string $base;

    protected string $source;

    protected string $publicRoot;

    protected string $staging;

    protected string $authoring;

    protected function setUpDistributionRoots(): void
    {
        $this->base = sys_get_temp_dir().'/grout-dist-'.bin2hex(random_bytes(4));
        $this->source = "{$this->base}/source";
        $this->publicRoot = "{$this->base}/public";
        $this->staging = "{$this->base}/staging";
        $this->authoring = "{$this->base}/authoring";
        File::ensureDirectoryExists($this->source);

        $this->app->bind(ModuleInstaller::class, fn ($app) => new ModuleInstaller(
            $this->publicRoot, 'widgets', $this->staging, $this->authoring, $app->make(FormSchemaGate::class),
        ));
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

    /** @return array<string, mixed> one manifest `files` member, pinned to the current bytes unless $integrity is given */
    protected function file(string $role, string $path, ?string $integrity = null, ?string $locale = null): array
    {
        return [
            'role' => $role,
            ...($locale === null ? [] : ['locale' => $locale]),
            'path' => $path,
            'integrity' => $integrity ?? $this->sri($path),
        ];
    }

    /** @return array<string, mixed> one manifest module entry */
    protected function module(string $path, ?string $source, array $files = [], ?string $integrity = null): array
    {
        return [
            'path' => $path,
            ...($source === null ? [] : ['source' => $source]),
            'integrity' => $integrity ?? $this->sri($source ?? basename($path)),
            'title' => basename($path),
            ...($files === [] ? [] : ['files' => $files]),
        ];
    }

    /** Write a manifest OUTSIDE the source directory and return its path. */
    protected function manifest(array $modules, string $name = 'manifest.json'): string
    {
        $path = "{$this->base}/{$name}";
        file_put_contents($path, json_encode(['modules' => $modules], JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT));

        return $path;
    }

    /** @return array{int, string} exit code and combined output of `grout:install <from> ...$options` */
    protected function install(array $options, ?string $from = null): array
    {
        $exit = Artisan::call('grout:install', ['from' => $from ?? $this->source, ...$options]);

        return [$exit, Artisan::output()];
    }

    /** @return array{int, string} exit code and output of `grout:manifest ...$paths` */
    protected function export(array $paths = []): array
    {
        $exit = Artisan::call('grout:manifest', ['paths' => $paths]);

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
        $this->assertDatabaseCount('installed_modules', 0);
        $this->assertDatabaseCount('installed_module_files', 0);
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
