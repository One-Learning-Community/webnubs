<?php

namespace Tests\Registry\Remote;

use Illuminate\Support\Facades\File;
use PHPUnit\Framework\Attributes\Test;
use Tests\Delivery\Prebuilt\BuildsSets;
use Tests\PackageTestCase;
use WebNubs\Laravel\Delivery\Prebuilt\PrebuiltSet;
use WebNubs\Laravel\Delivery\Prebuilt\SetKind;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\Archive\ArchiveReader;
use WebNubs\Laravel\Registry\Distribution\Distribution;
use WebNubs\Laravel\Registry\InstallRefused;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;
use WebNubs\Laravel\Registry\Remote\Change;
use WebNubs\Laravel\Registry\Remote\RegistryInstaller;
use WebNubs\Laravel\Registry\Remote\RegistryRefused;

final class RegistryInstallerTest extends PackageTestCase
{
    use BuildsSets;
    use FakeRegistry;

    private const REG = 'https://registry.example';

    protected function setUp(): void
    {
        parent::setUp();

        $this->setUpSets();
        config(['webnubs.sources.default' => ['url' => self::REG, 'token' => null, 'tarball_hosts' => []]]);
    }

    protected function tearDown(): void
    {
        $this->tearDownDistributionRoots();

        parent::tearDown();
    }

    private function installer(): RegistryInstaller
    {
        return $this->app->make(RegistryInstaller::class);
    }

    /** @param list<string> $versions @return array<string, array<string, mixed>> */
    private function serve(string $name, array $versions, ?string $latest = null, string $registry = self::REG, array $over = []): array
    {
        $widgets = [];
        foreach ($versions as $version) {
            $widgets[$version] = $this->fakeWidget($name, $version, $over);
        }
        $this->fakeRegistry($registry, $name, $widgets, ['latest' => $latest ?? end($versions)]);

        return $widgets;
    }

    private function directInstall(string $name, string $version): void
    {
        $w = $this->fakeWidget($name, $version);
        $module = ArchiveReader::read($w['bytes'], Integrity::parse($w['integrity']), 10 << 20, 5 << 20);
        $this->app->make(Installer::class)->install(new Distribution([$module]));
    }

    private function placedFiles(): int
    {
        return count(File::allFiles($this->publicRoot)) + count(File::allFiles($this->privateRoot));
    }

    #[Test]
    public function inspect_describes_the_widget_and_installs_nothing(): void
    {
        $this->serve('@acme/w', ['1.0.0'], over: ['externals' => ['lit']]);

        $c = $this->installer()->inspect('@acme/w');

        $this->assertSame('@acme/w@1.0.0', $c->package->spec());
        $this->assertSame(['@acme/w', 'Widget @acme/w', '1.0.0', ['lit'], []], [$c->widget, $c->title, $c->version, $c->externals, $c->unsuppliedExternals]);
        $this->assertGreaterThan(0, $c->moduleBytes);
        $this->assertSame(Change::New, $c->change);
        $this->assertNull($c->installedVersion);
        $this->assertSame(0, InstalledModule::count());
        $this->assertSame(0, $this->placedFiles());
    }

    #[Test]
    public function inspect_says_whether_the_package_carries_a_form_schema(): void
    {
        $schema = '{"\$schema":"https://json-schema.org/draft/2020-12/schema","configVersion":1,"type":"object","properties":{"a":{"type":"string","x-grout":{"label":"a.label","field":"string"}}}}';
        $this->serve('@acme/with', ['1.0.0'], over: ['formSchema' => $schema]);
        $this->serve('@acme/without', ['1.0.0']);

        $this->assertTrue($this->installer()->inspect('@acme/with')->hasFormSchema);
        $this->assertFalse($this->installer()->inspect('@acme/without')->hasFormSchema);
    }

    #[Test]
    public function inspect_resolves_a_tag_and_names_the_exact_version(): void
    {
        $this->serve('w', ['1.0.0', '1.1.0'], latest: '1.0.0');

        $this->assertSame('1.0.0', $this->installer()->inspect('w@latest')->package->version);
    }

    #[Test]
    public function inspect_flags_a_new_widget_an_update_a_reinstall_and_a_downgrade(): void
    {
        $w = $this->serve('@acme/w', ['1.0.0', '1.1.0', '1.2.0']);
        $this->assertSame(Change::New, $this->installer()->inspect('@acme/w@1.1.0')->change);
        $this->installer()->install('@acme/w@1.1.0', $w['1.1.0']['integrity']);

        $this->assertSame(Change::Update, $this->installer()->inspect('@acme/w@1.2.0')->change);
        $this->assertSame(Change::Reinstall, $this->installer()->inspect('@acme/w@1.1.0')->change);
        $down = $this->installer()->inspect('@acme/w@1.0.0');
        $this->assertSame(Change::Downgrade, $down->change);
        $this->assertSame('1.1.0', $down->installedVersion);
    }

    #[Test]
    public function inspect_compares_against_the_current_version_not_an_older_retained_one(): void
    {
        $w = $this->serve('@acme/w', ['1.0.0', '1.1.0']);
        $this->installer()->install('@acme/w@1.0.0', $w['1.0.0']['integrity']);
        $this->installer()->install('@acme/w@1.1.0', $w['1.1.0']['integrity']);

        $candidate = $this->installer()->inspect('@acme/w@1.0.0');

        $this->assertSame('1.1.0', $candidate->installedVersion);
        $this->assertSame(Change::Downgrade, $candidate->change);
    }

    #[Test]
    public function inspect_flags_other_origin_for_a_tarball_row_and_for_another_registry(): void
    {
        $this->directInstall('@acme/w', '1.0.0');
        $this->serve('@acme/w', ['1.1.0']);
        $this->assertSame(Change::OtherOrigin, $this->installer()->inspect('@acme/w@1.1.0')->change);

        $w = $this->serve('@acme/v', ['1.0.0']);
        $this->installer()->install('@acme/v@1.0.0', $w['1.0.0']['integrity']);
        $this->serve('@acme/v', ['1.1.0'], registry: 'https://other.example');
        $c = $this->installer()->inspect('@acme/v@1.1.0', 'https://other.example');
        $this->assertSame(Change::OtherOrigin, $c->change);
        $this->assertSame(self::REG, $c->installedOrigin->registry);
    }

    #[Test]
    public function inspect_lists_externals_the_active_runtime_lacks(): void
    {
        $this->app->make(PrebuiltSet::class)->installFolder(SetKind::Runtime, $this->runtimeSet());
        $this->serve('w', ['1.0.0'], over: ['externals' => ['lit', '@acme/missing']]);

        $this->assertSame(['@acme/missing'], $this->installer()->inspect('w')->unsuppliedExternals);
    }

    #[Test]
    public function install_places_and_records_the_widget_with_its_origin(): void
    {
        $w = $this->serve('@acme/w', ['1.0.0']);

        $rows = $this->installer()->install('@acme/w@1.0.0', $w['1.0.0']['integrity']);

        $row = $rows[0]->fresh();
        $this->assertSame(['@acme/w', '1.0.0', self::REG, '@acme/w'], [$row->name, $row->version, $row->origin_registry, $row->origin_package]);
        $this->assertGreaterThan(0, $this->placedFiles());
    }

    #[Test]
    public function install_with_a_tag_is_refused(): void
    {
        $w = $this->serve('w', ['1.0.0']);

        $this->expectException(RegistryRefused::class);
        $this->expectExceptionMessageMatches('/exact version/');

        $this->installer()->install('w@latest', $w['1.0.0']['integrity']);
    }

    #[Test]
    public function install_matches_hex_and_base64_spellings_of_the_approved_hash(): void
    {
        $w = $this->serve('w', ['1.0.0']);
        $hex = 'sha512-'.Integrity::parse($w['1.0.0']['integrity'])->digest;

        $this->assertSame('w', $this->installer()->install('w@1.0.0', $hex)[0]->name);
    }

    #[Test]
    public function a_changed_registry_hash_since_approval_is_refused_and_nothing_is_installed(): void
    {
        $approved = $this->serve('w', ['1.0.0'])['1.0.0']['integrity'];
        \Illuminate\Support\Facades\Http::swap(new \Illuminate\Http\Client\Factory); // the first fake would win; start the registry afresh
        $this->serve('w', ['1.0.0'], over: ['externals' => ['changed']]);

        try {
            $this->installer()->install('w@1.0.0', $approved);
            $this->fail('the changed hash should be refused');
        } catch (RegistryRefused $e) {
            $this->assertStringContainsString('different hash', $e->getMessage());
        }
        $this->assertSame(0, InstalledModule::count());
        $this->assertSame(0, $this->placedFiles());
    }

    #[Test]
    public function bytes_that_do_not_match_the_approved_hash_are_refused_with_no_files_left(): void
    {
        $a = $this->fakeWidget('w', '1.0.0');
        $b = $this->fakeWidget('w', '1.0.0', ['externals' => ['other']]);
        $this->fakeRegistry(self::REG, 'w', ['1.0.0' => ['bytes' => $b['bytes']] + $a], ['latest' => '1.0.0']);

        $this->expectException(InstallRefused::class);
        try {
            $this->installer()->install('w@1.0.0', $a['integrity']);
        } finally {
            $this->assertSame(0, InstalledModule::count());
            $this->assertSame(0, $this->placedFiles());
        }
    }

    #[Test]
    public function a_tag_that_moved_after_approval_does_not_change_what_is_installed(): void
    {
        $w = $this->serve('w', ['1.2.0', '1.3.0'], latest: '1.3.0');

        $this->assertSame('1.2.0', $this->installer()->install('w@1.2.0', $w['1.2.0']['integrity'])[0]->version);
    }

    #[Test]
    public function a_descriptor_named_like_another_widget_is_refused_and_the_existing_row_is_unchanged(): void
    {
        $this->directInstall('@acme/w', '1.0.0');
        $evil = $this->serve('@evil/x', ['1.0.0'], over: ['descriptorName' => '@acme/w']);

        try {
            $this->installer()->install('@evil/x@1.0.0', $evil['1.0.0']['integrity'], allowOriginChange: true);
            $this->fail('a descriptor named for another widget should be refused');
        } catch (RegistryRefused $e) {
            $this->assertStringContainsString('@acme/w', $e->getMessage());
        }
        $row = InstalledModule::firstWhere('name', '@acme/w');
        $this->assertSame('1.0.0', $row->version);
        $this->assertNull($row->origin());
    }

    #[Test]
    public function a_tarball_version_that_differs_from_the_registrys_is_refused(): void
    {
        $w = $this->serve('w', ['1.0.0'], over: ['packageVersion' => '9.9.9']);

        $this->expectException(RegistryRefused::class);
        $this->expectExceptionMessageMatches('/9\.9\.9/');

        $this->installer()->install('w@1.0.0', $w['1.0.0']['integrity']);
    }

    #[Test]
    public function an_other_origin_install_is_refused_naming_the_existing_origin(): void
    {
        $this->directInstall('@acme/w', '1.0.0');
        $w = $this->serve('@acme/w', ['1.1.0']);
        try {
            $this->installer()->install('@acme/w@1.1.0', $w['1.1.0']['integrity']);
            $this->fail('a tarball-installed widget should not be replaced silently');
        } catch (RegistryRefused $e) {
            $this->assertStringContainsString('tarball or folder', $e->getMessage());
        }

        $v = $this->serve('@acme/v', ['1.0.0']);
        $this->installer()->install('@acme/v@1.0.0', $v['1.0.0']['integrity']);
        $other = $this->serve('@acme/v', ['1.1.0'], registry: 'https://other.example');
        try {
            $this->installer()->install('@acme/v@1.1.0', $other['1.1.0']['integrity'], 'https://other.example');
            $this->fail('another registry should not replace it silently');
        } catch (RegistryRefused $e) {
            $this->assertStringContainsString(self::REG, $e->getMessage());
        }
        $this->assertSame('1.0.0', InstalledModule::firstWhere('name', '@acme/w')->version);
    }

    #[Test]
    public function allow_origin_change_replaces_it_and_records_the_new_origin(): void
    {
        $this->directInstall('@acme/w', '1.0.0');
        $w = $this->serve('@acme/w', ['1.1.0']);

        $row = $this->installer()->install('@acme/w@1.1.0', $w['1.1.0']['integrity'], allowOriginChange: true)[0]->fresh();

        $this->assertSame('1.1.0', $row->version);
        $this->assertSame(self::REG, $row->origin_registry);
    }

    #[Test]
    public function an_update_from_the_same_origin_is_allowed(): void
    {
        $w = $this->serve('@acme/w', ['1.0.0', '1.1.0']);
        $this->installer()->install('@acme/w@1.0.0', $w['1.0.0']['integrity']);

        $row = $this->installer()->install('@acme/w@1.1.0', $w['1.1.0']['integrity'])[0]->fresh();

        $this->assertSame('1.1.0', $row->version);
        $this->assertSame(2, InstalledModule::count(), 'an update adds a version');
        $this->assertSame(['1.1.0'], InstalledModule::current()->pluck('version')->all());
    }
}
