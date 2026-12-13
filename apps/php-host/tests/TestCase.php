<?php

namespace Tests;

use App\Grout\Runtime\RuntimeBuilds;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\File;

abstract class TestCase extends BaseTestCase
{
    /** The runtime build every page-rendering test sees: a per-test temp root, never the live one. */
    protected const RUNTIME_BUILD = 'feedfacecafe0001';

    protected string $runtimeRoot;

    protected function setUp(): void
    {
        parent::setUp();

        $this->runtimeRoot = sys_get_temp_dir().'/grout-runtime-'.bin2hex(random_bytes(4));
        File::ensureDirectoryExists("{$this->runtimeRoot}/public/runtime/".self::RUNTIME_BUILD);
        File::ensureDirectoryExists("{$this->runtimeRoot}/storage");
        file_put_contents("{$this->runtimeRoot}/storage/runtime.json", json_encode(['build' => self::RUNTIME_BUILD]));
        // The build's own runtime.json, as @webnubs/host-runtime ships it (RuntimeManifestTest
        // checks the fixture still maps what the package maps).
        copy(base_path('tests/fixtures/runtime.json'), "{$this->runtimeRoot}/public/runtime/".self::RUNTIME_BUILD.'/runtime.json');

        // A build command records the node that ran it; never into the live storage/.
        config(['grout.node_record' => "{$this->runtimeRoot}/storage/node.json"]);

        $this->app->instance(RuntimeBuilds::class, new RuntimeBuilds(
            "{$this->runtimeRoot}/public",
            'runtime',
            "{$this->runtimeRoot}/storage/runtime.json",
            "{$this->runtimeRoot}/storage/runtime-incoming",
        ));
    }

    /**
     * The fixture runtime.json every test build carries.
     *
     * @return array{imports: array<string, string>, viewer: string, files: array<string, string>, substrates: list<array<string, string>>, optional: array<string, mixed>}
     */
    protected static function runtimeManifest(): array
    {
        return json_decode((string) file_get_contents(base_path('tests/fixtures/runtime.json')), true, flags: JSON_THROW_ON_ERROR);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->runtimeRoot);

        parent::tearDown();
    }
}
