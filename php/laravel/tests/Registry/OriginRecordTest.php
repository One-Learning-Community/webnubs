<?php

namespace Tests\Registry;

use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use Tests\Registry\Remote\FakeRegistry;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\Archive\ArchiveReader;
use WebNubs\Laravel\Registry\Distribution\Distribution;
use WebNubs\Laravel\Registry\Distribution\DistributionModule;
use WebNubs\Laravel\Registry\InstallRefused;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;
use WebNubs\Laravel\Registry\Remote\Origin;

final class OriginRecordTest extends PackageTestCase
{
    use FakeRegistry;
    use InstallsDistributions;

    protected function setUp(): void
    {
        parent::setUp();

        $this->setUpDistributionRoots();
    }

    protected function tearDown(): void
    {
        $this->tearDownDistributionRoots();

        parent::tearDown();
    }

    private function module(string $name, string $version): DistributionModule
    {
        $widget = $this->fakeWidget($name, $version);

        return ArchiveReader::read($widget['bytes'], Integrity::parse($widget['integrity']), 10 * 1024 * 1024, 5 * 1024 * 1024);
    }

    private function install(string $name, string $version, ?Origin $origin = null): InstalledModule
    {
        $module = $this->module($name, $version);

        return $this->app->make(Installer::class)->install(new Distribution([$origin === null ? $module : $module->withOrigin($origin)]))[0];
    }

    #[Test]
    public function an_install_with_an_origin_records_it(): void
    {
        $row = $this->install('@acme/w', '1.0.0', new Origin('https://registry.example', '@acme/w'))->fresh();

        $this->assertSame('https://registry.example', $row->origin_registry);
        $this->assertSame('@acme/w', $row->origin_package);
        $this->assertTrue($row->origin()->equals(new Origin('https://registry.example', '@acme/w')));
    }

    #[Test]
    public function an_install_without_one_records_null_columns(): void
    {
        $row = $this->install('@acme/w', '1.0.0')->fresh();

        $this->assertNull($row->origin_registry);
        $this->assertNull($row->origin_package);
        $this->assertNull($row->origin());
    }

    #[Test]
    public function an_install_without_an_origin_over_a_row_that_has_one_clears_it(): void
    {
        $this->install('@acme/w', '1.0.0', new Origin('https://registry.example', '@acme/w'));

        $row = $this->install('@acme/w', '2.0.0')->fresh();

        $this->assertSame('2.0.0', $row->version);
        $this->assertNull($row->origin());
    }

    #[Test]
    public function a_reinstall_from_the_same_origin_keeps_it(): void
    {
        $origin = new Origin('https://registry.example', '@acme/w');
        $this->install('@acme/w', '1.0.0', $origin);

        $row = $this->install('@acme/w', '1.1.0', $origin)->fresh();

        $this->assertSame('1.1.0', $row->version);
        $this->assertTrue($row->origin()->equals($origin));
        $this->assertSame(2, InstalledModule::count(), 'the update is a second version; the first stays installed');
        $this->assertSame([$row->id], InstalledModule::current()->pluck('id')->all());
    }

    #[Test]
    public function a_refused_install_leaves_the_origin_of_the_row_it_would_have_replaced(): void
    {
        $old = new Origin('https://registry.example', '@acme/w');
        $this->install('@acme/w', '1.0.0', $old);

        try {
            // Two modules of one name in one install are refused (MODULE-038), after the row is read.
            $this->app->make(Installer::class)->install(new Distribution([
                $this->module('@acme/w', '2.0.0')->withOrigin(new Origin('https://other.example', '@acme/w')),
                $this->module('@acme/w', '2.0.1'),
            ]));
            $this->fail('the install should be refused');
        } catch (InstallRefused) {
        }

        $row = InstalledModule::firstWhere('name', '@acme/w');
        $this->assertSame('1.0.0', $row->version);
        $this->assertTrue($row->origin()->equals($old));
    }

    #[Test]
    public function origin_is_null_unless_both_columns_are_set(): void
    {
        $this->assertNull((new InstalledModule(['origin_registry' => 'https://r.example']))->origin());
        $this->assertNull((new InstalledModule(['origin_package' => '@a/w']))->origin());
        $this->assertTrue((new InstalledModule(['origin_registry' => 'https://r.example', 'origin_package' => '@a/w']))->origin()->equals(new Origin('https://r.example', '@a/w')));
    }
}
