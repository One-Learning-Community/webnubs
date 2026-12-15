<?php

namespace Tests\Registry;

use Illuminate\Support\Facades\File;
use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Registry\Models\InstalledModule;
use WebNubs\Laravel\Registry\Models\InstalledModuleFile;
use WebNubs\Laravel\Registry\Uninstaller;
use WebNubs\Laravel\Registry\UninstallRefused;

/** Removing an installed widget, or one version of it, and the bytes nothing else uses. */
final class UninstallerTest extends PackageTestCase
{
    use InstallsDistributions;

    protected function setUp(): void
    {
        parent::setUp();

        $this->setUpDistributionRoots();
        $this->write('w.js', 'export const w = 1;');
    }

    protected function tearDown(): void
    {
        $this->tearDownDistributionRoots();

        parent::tearDown();
    }

    private function uninstaller(): Uninstaller
    {
        return $this->app->make(Uninstaller::class);
    }

    private function install(string $name = '@acme/w', string $module = 'w.js', array $extra = []): InstalledModule
    {
        return $this->installListed([self::descriptor($name, $module, $extra)])[0];
    }

    private function filesOnDisk(string $root): int
    {
        return count(File::allFiles($root));
    }

    #[Test]
    public function removing_a_widget_removes_every_version_and_its_bytes(): void
    {
        $this->write('en.json', '{"a":"A"}');
        $this->install(extra: ['catalogs' => ['en' => 'en.json']]);
        $this->write('w.js', 'export const w = 2;');
        $this->install(extra: ['catalogs' => ['en' => 'en.json']]);

        $report = $this->uninstaller()->widget('@acme/w');

        $this->assertSame(2, $report->versions);
        $this->assertSame(0, InstalledModule::count());
        $this->assertSame(0, InstalledModuleFile::count());
        $this->assertSame(0, $this->filesOnDisk($this->publicRoot), 'module bytes');
        $this->assertSame(0, $this->filesOnDisk($this->privateRoot), 'authoring bytes');
    }

    #[Test]
    public function removing_an_older_version_leaves_the_current_one_whole(): void
    {
        $old = $this->install();
        $this->write('w.js', 'export const w = 2;');
        $current = $this->install();

        $report = $this->uninstaller()->version('@acme/w', (string) $old->integrity);

        $this->assertSame(1, $report->versions);
        $this->assertSame([$current->id], InstalledModule::pluck('id')->all());
        $this->assertTrue($current->fresh()->is_current);
        $this->assertFileDoesNotExist("{$this->publicRoot}/grout/{$old->served_path}");
        $this->assertFileExists("{$this->publicRoot}/grout/{$current->served_path}");
    }

    #[Test]
    public function a_version_may_be_named_in_base64_as_well_as_hex(): void
    {
        $old = $this->install();
        $this->write('w.js', 'export const w = 2;');
        $this->install();

        $this->uninstaller()->version('@acme/w', $old->integrity->toSri());

        $this->assertSame(1, InstalledModule::count());
    }

    #[Test]
    public function the_current_version_cannot_go_while_older_ones_stay(): void
    {
        $this->install();
        $this->write('w.js', 'export const w = 2;');
        $current = $this->install();

        try {
            $this->uninstaller()->version('@acme/w', (string) $current->integrity);
            $this->fail('expected a refusal');
        } catch (UninstallRefused $e) {
            $this->assertStringContainsString('current version', $e->getMessage());
        }

        $this->assertSame(2, InstalledModule::count());
        $this->assertFileExists("{$this->publicRoot}/grout/{$current->served_path}");
    }

    #[Test]
    public function the_only_version_can_be_removed_by_its_hash(): void
    {
        $only = $this->install();

        $this->uninstaller()->version('@acme/w', (string) $only->integrity);

        $this->assertSame(0, InstalledModule::count());
        $this->assertSame(0, $this->filesOnDisk($this->publicRoot));
    }

    #[Test]
    public function bytes_another_widget_still_uses_are_kept(): void
    {
        $this->write('en.json', '{"a":"A"}');
        $this->write('x.js', 'export const x = 1;');
        $a = $this->install('@acme/w', 'w.js', ['catalogs' => ['en' => 'en.json']]);
        $b = $this->install('@acme/x', 'x.js', ['catalogs' => ['en' => 'en.json']]);
        $this->assertSame($a->files->first()->stored_path, $b->files->first()->stored_path, 'one shared catalog file');

        $this->uninstaller()->widget('@acme/w');
        $this->assertFileExists("{$this->privateRoot}/authoring/{$b->files->first()->stored_path}");

        $this->uninstaller()->widget('@acme/x');
        $this->assertSame(0, $this->filesOnDisk($this->privateRoot));
    }

    #[Test]
    public function an_unknown_widget_is_refused(): void
    {
        $this->expectException(UninstallRefused::class);
        $this->expectExceptionMessage('@acme/nope');

        $this->uninstaller()->widget('@acme/nope');
    }

    #[Test]
    public function an_unknown_or_unreadable_version_is_refused_and_nothing_changes(): void
    {
        $this->install();

        foreach (['sha256-'.str_repeat('0', 64), 'not a hash'] as $bad) {
            try {
                $this->uninstaller()->version('@acme/w', $bad);
                $this->fail('expected a refusal');
            } catch (UninstallRefused) {
            }
        }

        $this->assertSame(1, InstalledModule::count());
    }
}
