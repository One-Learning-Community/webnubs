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

        // A build command records the node that ran it; never into the live storage/.
        config(['grout.node_record' => "{$this->runtimeRoot}/storage/node.json"]);

        $this->app->instance(RuntimeBuilds::class, new RuntimeBuilds(
            "{$this->runtimeRoot}/public",
            'runtime',
            "{$this->runtimeRoot}/storage/runtime.json",
            "{$this->runtimeRoot}/storage/runtime-incoming",
        ));
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->runtimeRoot);

        parent::tearDown();
    }
}
