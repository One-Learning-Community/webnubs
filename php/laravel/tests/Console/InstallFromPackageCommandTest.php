<?php

namespace Tests\Console;

use Illuminate\Support\Facades\Artisan;
use PHPUnit\Framework\Attributes\Test;
use Tests\Delivery\Prebuilt\BuildsSets;
use Tests\PackageTestCase;
use Tests\Registry\Remote\FakeRegistry;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\Archive\ArchiveReader;
use WebNubs\Laravel\Registry\Distribution\Distribution;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;

final class InstallFromPackageCommandTest extends PackageTestCase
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

    /** @param list<string> $versions @return array<string, array<string, mixed>> */
    private function serve(string $name, array $versions, ?string $latest = null, string $registry = self::REG): array
    {
        $widgets = [];
        foreach ($versions as $version) {
            $widgets[$version] = $this->fakeWidget($name, $version);
        }
        $this->fakeRegistry($registry, $name, $widgets, ['latest' => $latest ?? end($versions)]);

        return $widgets;
    }

    #[Test]
    public function it_shows_the_package_then_installs_when_confirmed(): void
    {
        $w = $this->serve('@acme/w', ['1.0.0']);

        $this->artisan('webnubs:install', ['--package' => '@acme/w'])
            ->expectsOutputToContain('@acme/w@1.0.0')
            ->expectsOutputToContain($w['1.0.0']['integrity'])
            ->expectsConfirmation('Install this?', 'yes')
            ->expectsOutputToContain('verified')
            ->assertSuccessful();

        $row = InstalledModule::firstWhere('name', '@acme/w');
        $this->assertSame([self::REG, '@acme/w'], [$row->origin_registry, $row->origin_package]);
    }

    #[Test]
    public function the_preview_says_when_the_package_has_no_form_schema(): void
    {
        $this->serve('@acme/w', ['1.0.0']);

        $this->artisan('webnubs:install', ['--package' => '@acme/w'])
            ->expectsOutputToContain('no form schema')
            ->expectsConfirmation('Install this?', 'no')
            ->assertSuccessful();
    }

    #[Test]
    public function it_installs_nothing_when_the_admin_says_no(): void
    {
        $this->serve('@acme/w', ['1.0.0']);

        $this->artisan('webnubs:install', ['--package' => '@acme/w'])
            ->expectsConfirmation('Install this?', 'no')
            ->expectsOutputToContain('Nothing was installed.')
            ->assertSuccessful();

        $this->assertSame(0, InstalledModule::count());
    }

    #[Test]
    public function a_matching_integrity_pre_approves_the_install(): void
    {
        $w = $this->serve('@acme/w', ['1.0.0']);

        $this->artisan('webnubs:install', ['--package' => '@acme/w@1.0.0', '--integrity' => $w['1.0.0']['integrity']])->assertSuccessful();

        $this->assertSame(1, InstalledModule::count());
    }

    #[Test]
    public function a_different_integrity_is_refused_without_installing(): void
    {
        $this->serve('@acme/w', ['1.0.0']);
        $other = $this->fakeWidget('@acme/w', '1.0.0', ['externals' => ['x']]);

        $this->artisan('webnubs:install', ['--package' => '@acme/w', '--integrity' => $other['integrity']])
            ->expectsOutputToContain('REFUSED')
            ->expectsOutputToContain('not the one the registry reports')
            ->assertFailed();

        $this->assertSame(0, InstalledModule::count());
    }

    #[Test]
    public function a_non_interactive_run_without_integrity_is_refused(): void
    {
        $w = $this->serve('@acme/w', ['1.0.0']);

        $code = Artisan::call('webnubs:install', ['--package' => '@acme/w', '--no-interaction' => true]);

        $this->assertSame(1, $code);
        $this->assertStringContainsString('--integrity='.$w['1.0.0']['integrity'], Artisan::output());
        $this->assertSame(0, InstalledModule::count());
    }

    #[Test]
    public function a_tag_resolves_and_the_exact_version_is_what_installs(): void
    {
        $this->serve('w', ['1.0.0', '1.1.0'], latest: '1.0.0');

        $this->artisan('webnubs:install', ['--package' => 'w@latest'])
            ->expectsOutputToContain('w@1.0.0')
            ->expectsConfirmation('Install this?', 'yes')
            ->assertSuccessful();

        $this->assertSame('1.0.0', InstalledModule::firstWhere('name', 'w')->version);
    }

    #[Test]
    public function an_other_origin_widget_is_refused_until_allow_origin_change(): void
    {
        $first = $this->fakeWidget('@acme/w', '1.0.0');
        $this->app->make(Installer::class)->install(new Distribution([ArchiveReader::read($first['bytes'], Integrity::parse($first['integrity']), 10 << 20, 5 << 20)]));
        $w = $this->serve('@acme/w', ['1.1.0']);
        $args = ['--package' => '@acme/w@1.1.0', '--integrity' => $w['1.1.0']['integrity']];

        $this->artisan('webnubs:install', $args)->expectsOutputToContain('tarball or folder')->assertFailed();
        $this->assertSame('1.0.0', InstalledModule::current()->firstWhere('name', '@acme/w')->version);

        $this->artisan('webnubs:install', $args + ['--allow-origin-change' => true])->assertSuccessful();
        $this->assertSame('1.1.0', InstalledModule::current()->firstWhere('name', '@acme/w')->version);
    }

    #[Test]
    public function registry_replaces_the_configured_registry_for_the_run(): void
    {
        $w = $this->serve('w', ['1.0.0'], registry: 'https://other.example');

        $this->artisan('webnubs:install', ['--package' => 'w', '--registry' => 'https://other.example', '--integrity' => $w['1.0.0']['integrity']])->assertSuccessful();

        $this->assertSame('https://other.example', InstalledModule::firstWhere('name', 'w')->origin_registry);
    }

    #[Test]
    public function package_stands_alone(): void
    {
        foreach ([['from' => '/some/folder'], ['--archive' => 'x.tgz'], ['--manifest' => 'm.json'], ['--trust-on-first-install' => true]] as $extra) {
            $this->artisan('webnubs:install', ['--package' => 'w'] + $extra)->expectsOutputToContain('--package stands alone')->assertFailed();
        }
    }

    #[Test]
    public function registry_and_allow_origin_change_need_package(): void
    {
        $this->artisan('webnubs:install', ['--registry' => 'https://x.example'])->expectsOutputToContain('--package')->assertFailed();
        $this->artisan('webnubs:install', ['--allow-origin-change' => true])->expectsOutputToContain('--package')->assertFailed();
    }
}
