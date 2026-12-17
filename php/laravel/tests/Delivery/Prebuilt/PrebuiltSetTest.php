<?php

namespace Tests\Delivery\Prebuilt;

use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Delivery\Prebuilt\ActiveSets;
use WebNubs\Laravel\Delivery\Prebuilt\Models\PrebuiltSetRecord;
use WebNubs\Laravel\Delivery\Prebuilt\PrebuiltSet;
use WebNubs\Laravel\Delivery\Prebuilt\PrebuiltSetRefused;
use WebNubs\Laravel\Delivery\Prebuilt\SetKind;
use WebNubs\Laravel\Registry\IntegrityMismatch;
use WebNubs\Laravel\Registry\Placement\Placement;
use WebNubs\Laravel\Registry\Placement\PlacementFactory;

final class PrebuiltSetTest extends PackageTestCase
{
    use BuildsSets;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpSets();
    }

    protected function tearDown(): void
    {
        $this->tearDownDistributionRoots();
        parent::tearDown();
    }

    private function sets(): PrebuiltSet
    {
        return $this->app->make(PrebuiltSet::class);
    }

    private function refusal(callable $do): string
    {
        try {
            $do();
        } catch (PrebuiltSetRefused $e) {
            return $e->getMessage();
        }
        $this->fail('Expected the set to be refused.');
    }

    #[Test]
    public function a_folder_is_placed_whole_and_made_active(): void
    {
        $dir = $this->runtimeSet();
        $record = $this->sets()->installFolder(SetKind::Runtime, $dir);

        $this->assertTrue($record->active);
        $this->assertSame('runtime', $record->kind);
        $this->assertSame('wn', $record->disk);
        $this->assertSame("grout/runtime/{$record->build}", $record->path);
        foreach (['viewer.js', 'viewer.js.map', 'shared.js', 'lit.js', 'base.js', 'runtime.json'] as $file) {
            $this->assertFileEquals("{$dir}/{$file}", "{$this->publicRoot}/grout/runtime/{$record->build}/{$file}", $file);
        }
        $this->assertSame($record->build, $this->app->make(ActiveSets::class)->runtime()?->build);
        $this->assertSame(['lit', '@webnubs/widget-base', '@webnubs/viewer'], $this->app->make(ActiveSets::class)->manifest(SetKind::Runtime)?->supplied());
    }

    #[Test]
    public function an_archive_is_read_from_package_dist(): void
    {
        [$bytes, $integrity] = $this->packSet($this->playerSet());
        $record = $this->sets()->installArchive(SetKind::Player, $bytes, $integrity);

        $this->assertSame('player', $record->kind);
        $this->assertFileExists("{$this->publicRoot}/grout/player/{$record->build}/boot.js.map");
        $this->assertFileExists("{$this->publicRoot}/grout/player/{$record->build}/player.json");
    }

    #[Test]
    public function an_archive_that_does_not_match_its_pin_is_refused(): void
    {
        [$bytes] = $this->packSet($this->runtimeSet());
        $this->expectException(IntegrityMismatch::class);
        $this->sets()->installArchive(SetKind::Runtime, $bytes, 'sha512-'.base64_encode(str_repeat('a', 64)));
    }

    #[Test]
    public function an_archive_without_a_dist_manifest_is_refused(): void
    {
        $gz = \Tests\Support\TarBuilder::new()->dir('package/')->file('package/package.json', '{}')->gz();
        $integrity = \WebNubs\Laravel\Integrity\Integrity::ofBytes($gz, \WebNubs\Laravel\Integrity\HashAlgorithm::Sha512)->toSri();

        $this->assertStringContainsString('dist/runtime.json', $this->refusal(fn () => $this->sets()->installArchive(SetKind::Runtime, $gz, $integrity)));
    }

    #[Test]
    public function refuses_a_changed_byte(): void
    {
        $dir = $this->runtimeSet();
        file_put_contents("{$dir}/lit.js", "export const f = 'tampered';");

        $message = $this->refusal(fn () => $this->sets()->installFolder(SetKind::Runtime, $dir));
        $this->assertStringContainsString('lit.js', $message);
        $this->assertStringContainsString('integrity', $message);
        $this->assertSame(0, PrebuiltSetRecord::count());
        $this->assertDirectoryDoesNotExist("{$this->publicRoot}/grout/runtime");
    }

    #[Test]
    public function refuses_a_changed_map_through_the_build_digest(): void
    {
        $dir = $this->runtimeSet();
        file_put_contents("{$dir}/viewer.js.map", '{"version":3,"tampered":true}');

        $this->assertStringContainsString('build', $this->refusal(fn () => $this->sets()->installFolder(SetKind::Runtime, $dir)));
        $this->assertSame(0, PrebuiltSetRecord::count());
    }

    #[Test]
    public function refuses_a_missing_listed_file(): void
    {
        $dir = $this->runtimeSet();
        unlink("{$dir}/shared.js");

        $message = $this->refusal(fn () => $this->sets()->installFolder(SetKind::Runtime, $dir));
        $this->assertStringContainsString('shared.js', $message);
        $this->assertStringContainsString('not there', $message);
    }

    #[Test]
    public function refuses_an_unlisted_module_file(): void
    {
        $dir = $this->runtimeSet();
        file_put_contents("{$dir}/extra.js", 'export {};');

        $message = $this->refusal(fn () => $this->sets()->installFolder(SetKind::Runtime, $dir));
        $this->assertStringContainsString('extra.js', $message);
        $this->assertStringContainsString('does not list', $message);
    }

    #[Test]
    public function refuses_an_unlisted_module_file_in_a_subfolder(): void
    {
        $dir = $this->runtimeSet();
        mkdir("{$dir}/deep");
        file_put_contents("{$dir}/deep/x.js", 'export {};');

        $this->assertStringContainsString('deep/x.js', $this->refusal(fn () => $this->sets()->installFolder(SetKind::Runtime, $dir)));
    }

    #[Test]
    public function refuses_a_wrong_build_digest(): void
    {
        $dir = $this->runtimeSet();
        $manifest = json_decode((string) file_get_contents("{$dir}/runtime.json"), true);
        $manifest['build'] = '0000000000000000';
        file_put_contents("{$dir}/runtime.json", json_encode($manifest));

        $message = $this->refusal(fn () => $this->sets()->installFolder(SetKind::Runtime, $dir));
        $this->assertStringContainsString('0000000000000000', $message);
        $this->assertStringContainsString('digest to', $message);
    }

    #[Test]
    public function refuses_a_symlink_in_a_folder(): void
    {
        $dir = $this->runtimeSet();
        symlink("{$dir}/viewer.js", "{$dir}/link.js.map");

        $this->assertStringContainsString('symlink', $this->refusal(fn () => $this->sets()->installFolder(SetKind::Runtime, $dir)));
    }

    #[Test]
    public function identical_reinstall_is_unchanged(): void
    {
        $dir = $this->runtimeSet();
        $first = $this->sets()->installFolder(SetKind::Runtime, $dir);
        $this->assertSame('installed', $first->outcome);

        $placed = "{$this->publicRoot}/grout/runtime/{$first->build}/viewer.js";
        touch($placed, 1_000_000_000);
        clearstatcache();

        $second = $this->sets()->installFolder(SetKind::Runtime, $dir);

        $this->assertSame('unchanged', $second->outcome);
        $this->assertSame($first->id, $second->id);
        $this->assertSame(1, PrebuiltSetRecord::count());
        clearstatcache();
        $this->assertSame(1_000_000_000, filemtime($placed));
    }

    #[Test]
    public function an_identical_reinstall_corrects_each_files_type_and_rewrites_nothing(): void
    {
        $dir = $this->runtimeSet();
        $first = $this->sets()->installFolder(SetKind::Runtime, $dir);

        $corrected = new \ArrayObject;
        $this->app->bind(PlacementFactory::class, fn () => new class($corrected) extends PlacementFactory
        {
            public function __construct(private readonly \ArrayObject $corrected) {}

            public function for(string $disk, string $prefix, string $staging): Placement
            {
                $real = parent::for($disk, $prefix, $staging);

                return new class($real, $this->corrected) implements Placement
                {
                    public function __construct(private readonly Placement $real, private readonly \ArrayObject $corrected) {}

                    public function put(string $path, string $bytes, string $sha256, array &$created): void
                    {
                        throw new \LogicException("an unchanged set must not place {$path}");
                    }

                    public function remove(array $created): void {}

                    public function forget(string $path): void {}

                    public function correctType(string $path): void
                    {
                        $this->corrected[] = $path;
                        $this->real->correctType($path);
                    }
                };
            }
        });

        $second = $this->sets()->installFolder(SetKind::Runtime, $dir);

        $this->assertSame('unchanged', $second->outcome);
        $this->assertContains("runtime/{$first->build}/viewer.js", $corrected->getArrayCopy());
        $this->assertContains("runtime/{$first->build}/runtime.json", $corrected->getArrayCopy());
    }

    #[Test]
    public function activation_is_atomic(): void
    {
        $one = $this->sets()->installFolder(SetKind::Runtime, $this->runtimeSet('one'));
        $two = $this->sets()->installFolder(SetKind::Runtime, $this->runtimeSet('two'));

        $this->assertNotSame($one->build, $two->build);
        $this->assertSame(1, PrebuiltSetRecord::where('kind', 'runtime')->where('active', true)->count());
        $this->assertSame($two->build, PrebuiltSetRecord::where('kind', 'runtime')->where('active', true)->value('build'));
        $this->assertSame($two->build, $this->app->make(ActiveSets::class)->runtime()?->build);
    }

    #[Test]
    public function an_earlier_build_can_be_made_active_again(): void
    {
        $oneDir = $this->runtimeSet('one');
        $one = $this->sets()->installFolder(SetKind::Runtime, $oneDir);
        $this->sets()->installFolder(SetKind::Runtime, $this->runtimeSet('two'));

        $back = $this->sets()->installFolder(SetKind::Runtime, $oneDir);

        $this->assertSame('activated', $back->outcome);
        $this->assertSame($one->build, $back->build);
        $this->assertSame(1, PrebuiltSetRecord::where('active', true)->count());
        $this->assertSame(2, PrebuiltSetRecord::count());
    }

    #[Test]
    public function kinds_are_independent(): void
    {
        $this->sets()->installFolder(SetKind::Runtime, $this->runtimeSet());
        $this->sets()->installFolder(SetKind::Player, $this->playerSet());

        $this->assertSame(2, PrebuiltSetRecord::where('active', true)->count());
    }

    #[Test]
    public function a_refused_install_leaves_the_active_set_alone(): void
    {
        $one = $this->sets()->installFolder(SetKind::Runtime, $this->runtimeSet('one'));
        $bad = $this->runtimeSet('two');
        file_put_contents("{$bad}/shared.js", 'tampered');

        $this->refusal(fn () => $this->sets()->installFolder(SetKind::Runtime, $bad));

        $this->assertSame($one->build, $this->app->make(ActiveSets::class)->runtime()?->build);
        $this->assertSame(1, PrebuiltSetRecord::count());
    }

    #[Test]
    public function the_real_host_runtime_folder_installs_and_its_build_digest_matches(): void
    {
        $dist = __DIR__.'/../../../../../packages/host-runtime/dist';
        if (! is_file("{$dist}/runtime.json")) {
            $this->markTestSkipped('packages/host-runtime/dist is not built; run `pnpm --filter @webnubs/host-runtime build`.');
        }

        $record = $this->sets()->installFolder(SetKind::Runtime, $dist);

        $this->assertSame(json_decode((string) file_get_contents("{$dist}/runtime.json"), true)['build'], $record->build);
        $this->assertContains('lit', $this->app->make(ActiveSets::class)->manifest(SetKind::Runtime)?->supplied());
    }

    #[Test]
    public function the_real_host_runtime_tarball_shape_installs_within_the_registry_limits(): void
    {
        $dist = __DIR__.'/../../../../../packages/host-runtime/dist';
        if (! is_file("{$dist}/runtime.json")) {
            $this->markTestSkipped('packages/host-runtime/dist is not built; run `pnpm --filter @webnubs/host-runtime build`.');
        }

        [$bytes, $integrity] = $this->packSet($dist);
        $record = $this->sets()->installArchive(SetKind::Runtime, $bytes, $integrity);

        $this->assertSame(json_decode((string) file_get_contents("{$dist}/runtime.json"), true)['build'], $record->build);
    }

    #[Test]
    public function the_real_player_folder_installs(): void
    {
        $dist = __DIR__.'/../../../../../packages/player/dist';
        if (! is_file("{$dist}/player.json")) {
            $this->markTestSkipped('packages/player/dist is not built; run `pnpm --filter @webnubs/player build`.');
        }

        $record = $this->sets()->installFolder(SetKind::Player, $dist);

        $this->assertSame(json_decode((string) file_get_contents("{$dist}/player.json"), true)['build'], $record->build);
    }
}
