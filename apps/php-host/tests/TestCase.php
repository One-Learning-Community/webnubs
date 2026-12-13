<?php

namespace Tests;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Tests\Support\PrebuiltFixtures;
use WebNubs\Laravel\Delivery\Prebuilt\PrebuiltSet;
use WebNubs\Laravel\Delivery\Prebuilt\SetKind;

abstract class TestCase extends BaseTestCase
{
    /** A per-test temp root: the registry's disks and staging, never the live ones. */
    protected string $runtimeRoot;

    protected function setUp(): void
    {
        parent::setUp();

        $this->runtimeRoot = sys_get_temp_dir().'/grout-runtime-'.bin2hex(random_bytes(4));
        File::ensureDirectoryExists("{$this->runtimeRoot}/public");
        File::ensureDirectoryExists("{$this->runtimeRoot}/storage");

        // A build command records the node that ran it; never into the live storage/.
        config(['grout.node_record' => "{$this->runtimeRoot}/storage/node.json"]);
        // A test with a database gets what every page needs: an active runtime and player.
        if (in_array(RefreshDatabase::class, class_uses_recursive($this), true)) {
            $this->installDeliverySets();
        }
    }

    /**
     * Install the fixture runtime and player, as `webnubs:runtime` and `webnubs:player` do.
     *
     * They are placed on the registry's module disk and staged beside it (one filesystem): under
     * the temp root, never public/. The disk and staging settings are put back afterwards, and the
     * disk forgotten, so a test that points the registry at roots of its own gets its own disk.
     */
    protected function installDeliverySets(): void
    {
        $keys = ['filesystems.disks.grout_public.root', 'webnubs.registry.staging'];
        $before = array_map(config(...), array_combine($keys, $keys));
        config([
            'filesystems.disks.grout_public.root' => "{$this->runtimeRoot}/public",
            'webnubs.registry.staging' => "{$this->runtimeRoot}/storage/install-incoming",
        ]);

        try {
            $sets = $this->app->make(PrebuiltSet::class);
            $sets->installFolder(SetKind::Runtime, PrebuiltFixtures::runtimeDir());
            $sets->installFolder(SetKind::Player, PrebuiltFixtures::playerDir());
        } finally {
            config($before);
            Storage::forgetDisk('grout_public');
        }
    }

    /**
     * The fixture runtime.json every test runtime carries.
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
