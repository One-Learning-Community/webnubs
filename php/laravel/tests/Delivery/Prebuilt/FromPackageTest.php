<?php

namespace Tests\Delivery\Prebuilt;

use Illuminate\Support\Facades\File;
use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Delivery\Prebuilt\Models\PrebuiltSetRecord;
use WebNubs\Laravel\Delivery\Prebuilt\PrebuiltSet;
use WebNubs\Laravel\Delivery\Prebuilt\PrebuiltSetRefused;
use WebNubs\Laravel\Delivery\Prebuilt\SetKind;

/** Installing the runtime or the player from an installed npm package folder (node_modules/@webnubs/...). */
final class FromPackageTest extends PackageTestCase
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

    /** A package folder holding `$set` as its dist/. */
    private function package(string $set, string $name = '@webnubs/host-runtime', string $version = '1.2.3'): string
    {
        $dir = "{$this->base}/pkg-".bin2hex(random_bytes(4));
        File::copyDirectory($set, "{$dir}/dist");
        file_put_contents("{$dir}/package.json", json_encode(['name' => $name, 'version' => $version]));

        return $dir;
    }

    private function build(string $set, SetKind $kind = SetKind::Runtime): string
    {
        return json_decode((string) file_get_contents("{$set}/{$kind->manifestFile()}"), true)['build'];
    }

    private function sets(): PrebuiltSet
    {
        return $this->app->make(PrebuiltSet::class);
    }

    private function refused(callable $fn, string $contains): void
    {
        try {
            $fn();
            $this->fail('expected a refusal');
        } catch (PrebuiltSetRefused $e) {
            $this->assertStringContainsString($contains, $e->getMessage());
        }
        $this->assertSame(0, PrebuiltSetRecord::count(), 'nothing was recorded');
    }

    #[Test]
    public function the_runtime_installs_from_its_package_folder(): void
    {
        $set = $this->runtimeSet();

        $record = $this->sets()->installPackage(SetKind::Runtime, $this->package($set));

        $this->assertSame($this->build($set), $record->build);
        $this->assertSame('installed', $record->outcome);
    }

    #[Test]
    public function the_player_installs_from_its_package_folder(): void
    {
        $set = $this->playerSet();

        $record = $this->sets()->installPackage(SetKind::Player, $this->package($set, '@webnubs/player'));

        $this->assertSame($this->build($set, SetKind::Player), $record->build);
    }

    #[Test]
    public function a_symlinked_package_folder_works_as_pnpm_lays_it_out(): void
    {
        $real = $this->package($this->runtimeSet());
        $link = "{$this->base}/node_modules-link";
        symlink($real, $link);

        $this->assertSame('installed', $this->sets()->installPackage(SetKind::Runtime, $link)->outcome);
    }

    #[Test]
    public function a_symlink_inside_dist_is_still_refused(): void
    {
        $pkg = $this->package($this->runtimeSet());
        symlink('/etc/hosts', "{$pkg}/dist/extra.js");

        $this->refused(fn () => $this->sets()->installPackage(SetKind::Runtime, $pkg), 'symlink');
    }

    #[Test]
    public function one_kind_is_never_installed_as_the_other(): void
    {
        $runtime = $this->package($this->runtimeSet());
        $player = $this->package($this->playerSet(), '@webnubs/player');

        $this->refused(fn () => $this->sets()->installPackage(SetKind::Player, $runtime), '@webnubs/player');
        $this->refused(fn () => $this->sets()->installPackage(SetKind::Runtime, $player), '@webnubs/host-runtime');
    }

    #[Test]
    public function a_folder_that_is_not_a_package_with_a_dist_is_refused_plainly(): void
    {
        $this->refused(fn () => $this->sets()->installPackage(SetKind::Runtime, "{$this->base}/nope"), 'No directory');

        $bare = "{$this->base}/bare";
        File::ensureDirectoryExists($bare);
        $this->refused(fn () => $this->sets()->installPackage(SetKind::Runtime, $bare), 'package.json');

        file_put_contents("{$bare}/package.json", json_encode(['name' => '@webnubs/host-runtime']));
        $this->refused(fn () => $this->sets()->installPackage(SetKind::Runtime, $bare), 'dist/runtime.json');
    }

    #[Test]
    public function a_matching_tree_pin_installs_and_a_wrong_one_refuses_before_placing_anything(): void
    {
        $set = $this->runtimeSet();
        $pkg = $this->package($set);

        $this->refused(fn () => $this->sets()->installPackage(SetKind::Runtime, $pkg, '0123456789abcdef'), $this->build($set));
        $this->assertSame([], self::entriesUnder($this->publicRoot), 'nothing was placed');

        $this->assertSame('installed', $this->sets()->installPackage(SetKind::Runtime, $pkg, $this->build($set))->outcome);
    }

    #[Test]
    public function the_command_installs_from_a_package_and_names_its_version(): void
    {
        $set = $this->runtimeSet();
        $build = $this->build($set);

        $this->artisan('webnubs:runtime', ['--from-package' => $this->package($set)])
            ->expectsOutput("runtime: build {$build} installed and active (package version 1.2.3)")
            ->assertSuccessful();
    }

    #[Test]
    public function the_player_command_takes_a_package_and_a_tree_pin(): void
    {
        $set = $this->playerSet();
        $build = $this->build($set, SetKind::Player);

        $this->artisan('webnubs:player', ['--from-package' => $this->package($set, '@webnubs/player'), '--tree' => $build])
            ->assertSuccessful();
        $this->artisan('webnubs:player', ['--from-package' => $this->package($set, '@webnubs/player'), '--tree' => 'ffffffffffffffff'])
            ->expectsOutputToContain($build)
            ->assertFailed();
    }

    #[Test]
    public function from_package_stands_alone_and_tree_goes_only_with_it(): void
    {
        $set = $this->runtimeSet();
        $pkg = $this->package($set);

        $this->artisan('webnubs:runtime', ['dir' => $set, '--from-package' => $pkg])->expectsOutputToContain('stands alone')->assertFailed();
        $this->artisan('webnubs:runtime', ['--from-package' => $pkg, '--archive' => 'x.tgz'])->expectsOutputToContain('stands alone')->assertFailed();
        $this->artisan('webnubs:runtime', ['--from-package' => $pkg, '--integrity' => 'sha512-x'])->expectsOutputToContain('stands alone')->assertFailed();
        $this->artisan('webnubs:runtime', ['dir' => $set, '--tree' => $this->build($set)])->expectsOutputToContain('--from-package')->assertFailed();
        $this->assertSame(0, PrebuiltSetRecord::count());
    }

    #[Test]
    public function an_empty_tree_pin_is_refused_not_dropped(): void
    {
        $pkg = $this->package($this->runtimeSet());

        // A deploy script's `--tree "$EMPTY_VARIABLE"`: the pin must not silently vanish.
        $this->artisan('webnubs:runtime', ['--from-package' => $pkg, '--tree' => ''])
            ->expectsOutputToContain('--tree needs a value')
            ->assertFailed();

        $this->assertSame(0, PrebuiltSetRecord::count());
    }
}
