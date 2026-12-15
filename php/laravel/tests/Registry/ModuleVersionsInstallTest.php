<?php

namespace Tests\Registry;

use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Registry\InstallRefused;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/** An update adds a version and keeps the old one. */
final class ModuleVersionsInstallTest extends PackageTestCase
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

    private function install(string $name = '@acme/w', string $module = 'w.js'): InstalledModule
    {
        return $this->installListed([self::descriptor($name, $module)])[0];
    }

    #[Test]
    public function new_bytes_under_the_same_name_add_a_version_and_demote_the_old_one(): void
    {
        $first = $this->install();
        $this->write('w.js', 'export const w = 2;');
        $second = $this->install();

        $this->assertSame(2, InstalledModule::where('name', '@acme/w')->count());
        $this->assertNotSame($first->id, $second->id);
        $this->assertFalse($first->fresh()->is_current);
        $this->assertTrue($second->fresh()->is_current);
        $this->assertSame([$second->id], InstalledModule::current()->pluck('id')->all());
        $this->assertFileExists("{$this->publicRoot}/grout/{$first->served_path}", 'the old bytes stay served');
    }

    #[Test]
    public function reinstalling_older_bytes_makes_that_row_current_again(): void
    {
        $first = $this->install();
        $this->write('w.js', 'export const w = 2;');
        $second = $this->install();

        $this->write('w.js', 'export const w = 1;');
        $again = $this->install();

        $this->assertSame($first->id, $again->id, 'the existing row is reused, not duplicated');
        $this->assertSame(2, InstalledModule::count());
        $this->assertTrue($first->fresh()->is_current);
        $this->assertFalse($second->fresh()->is_current);
    }

    #[Test]
    public function a_superseded_versions_files_are_untouched_by_the_next_install(): void
    {
        $this->write('en.json', '{"a":"A"}');
        $first = $this->installListed([self::descriptor('@acme/w', 'w.js', ['catalogs' => ['en' => 'en.json']])])[0];
        $this->assertSame(1, $first->files()->count());

        $this->write('w.js', 'export const w = 2;');
        $this->installListed([self::descriptor('@acme/w', 'w.js', ['catalogs' => ['en' => 'en.json']])]);

        $this->assertSame(1, $first->fresh()->files()->count());
    }

    #[Test]
    public function a_different_name_cannot_take_a_current_modules_path(): void
    {
        $this->install('@a/x');
        $this->write('other/w.js', 'export const other = 1;');

        try {
            $this->installListed([self::descriptor('@b/y', 'other/w.js')]);
            $this->fail('expected the install to be refused');
        } catch (InstallRefused $e) {
            $this->assertStringContainsString('"@a/x"', $e->getMessage());
            $this->assertStringContainsString('(MODULE-038)', $e->getMessage());
        }
    }

    #[Test]
    public function a_superseded_modules_path_can_be_taken_by_another_name(): void
    {
        // @a/x moves to another path, so only its old version still sits at widgets/w.js.
        $this->install('@a/x');
        $this->write('moved.js', 'export const moved = 1;');
        $this->installListed([self::descriptor('@a/x', 'moved.js')]);

        $taken = $this->install('@b/y', 'w.js');

        $this->assertSame('@b/y', $taken->name);
        $this->assertTrue($taken->is_current);
        $this->assertSame(['@a/x', '@b/y'], InstalledModule::current()->orderBy('name')->pluck('name')->all());
    }
}
