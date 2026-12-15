<?php

namespace Tests\Registry\Remote;

use Illuminate\Http\Client\Factory;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\Test;
use Tests\Delivery\Prebuilt\BuildsSets;
use Tests\PackageTestCase;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\Archive\ArchiveReader;
use WebNubs\Laravel\Registry\Distribution\Distribution;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Remote\Outdated;
use WebNubs\Laravel\Registry\Remote\RegistryInstaller;

final class OutdatedTest extends PackageTestCase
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

    /** Serves `$name` at the given versions with `$latest` as its latest tag. */
    private function serve(string $name, array $versions, string $latest, string $registry = self::REG): array
    {
        $widgets = [];
        foreach ($versions as $version) {
            $widgets[$version] = $this->fakeWidget($name, $version);
        }
        $this->fakeRegistry($registry, $name, $widgets, ['latest' => $latest]);

        return $widgets;
    }

    /** Installs `$name@$version` from a registry that serves it, so the row has an origin. */
    private function installed(string $name, string $version = '1.0.0', string $registry = self::REG): void
    {
        $w = $this->serve($name, [$version], $version, $registry);
        $this->app->make(RegistryInstaller::class)->install("{$name}@{$version}", $w[$version]['integrity'], $registry);
    }

    /** The registry as it is later: the earlier fakes are dropped and `latest` has moved. */
    private function freshRegistry(): void
    {
        Http::swap(new Factory);
    }

    private function check(): \WebNubs\Laravel\Registry\Remote\OutdatedReport
    {
        return $this->app->make(Outdated::class)->check();
    }

    #[Test]
    public function a_higher_stable_latest_is_reported(): void
    {
        $this->installed('@acme/w');
        $this->freshRegistry();
        $this->serve('@acme/w', ['1.0.0', '1.1.0'], '1.1.0');

        $report = $this->check();

        $this->assertCount(1, $report->available);
        $w = $report->available[0];
        $this->assertSame(['@acme/w', '@acme/w', '1.0.0', '1.1.0', self::REG], [$w->widget, $w->package, $w->installed, $w->latest, $w->registry]);
        $this->assertSame([], $report->failed);
    }

    #[Test]
    public function a_superseded_version_is_not_reported_when_the_current_one_is_the_latest(): void
    {
        $w = $this->serve('@acme/w', ['1.0.0', '1.1.0'], '1.1.0');
        $installer = $this->app->make(RegistryInstaller::class);
        $installer->install('@acme/w@1.0.0', $w['1.0.0']['integrity']);
        $installer->install('@acme/w@1.1.0', $w['1.1.0']['integrity']);

        $report = $this->check();

        $this->assertSame([], $report->available);
    }

    #[Test]
    public function an_equal_or_lower_latest_is_not_reported(): void
    {
        $this->installed('@acme/w', '1.0.0');

        foreach (['1.0.0', '0.9.0'] as $latest) {
            $this->freshRegistry();
            $this->serve('@acme/w', [$latest], $latest);
            $this->assertSame([], $this->check()->available, "latest {$latest}");
        }
    }

    #[Test]
    public function a_pre_release_latest_is_never_offered(): void
    {
        $this->installed('@acme/w');
        $this->freshRegistry();
        $this->serve('@acme/w', ['2.0.0-rc.1'], '2.0.0-rc.1');

        $this->assertSame([], $this->check()->available);
    }

    #[Test]
    public function a_widget_without_an_origin_is_skipped_and_asks_nothing(): void
    {
        $w = $this->fakeWidget('@acme/w', '1.0.0');
        $this->app->make(Installer::class)->install(new Distribution([ArchiveReader::read($w['bytes'], Integrity::parse($w['integrity']), 10 << 20, 5 << 20)]));
        Http::fake();

        $this->assertSame([], $this->check()->available);
        Http::assertNothingSent();
    }

    #[Test]
    public function no_tarball_is_downloaded(): void
    {
        $this->installed('@acme/w');
        $this->freshRegistry();
        $this->serve('@acme/w', ['1.0.0', '1.1.0'], '1.1.0');

        $this->check();

        Http::assertNotSent(fn (Request $r) => str_ends_with($r->url(), '.tgz'));
    }

    #[Test]
    public function one_registry_failing_does_not_stop_the_others(): void
    {
        foreach (['@acme/a', '@acme/b', '@acme/c'] as $name) {
            $this->installed($name);
        }
        $this->freshRegistry();
        $this->serve('@acme/a', ['1.0.0', '1.1.0'], '1.1.0');
        Http::fake([self::REG.'/@acme%2Fb' => Http::response('gone', 404), self::REG.'/@acme%2Fc' => Http::response('boom', 500)]);

        $report = $this->check();

        $this->assertSame(['@acme/a'], array_map(fn ($w) => $w->widget, $report->available));
        $this->assertSame(['@acme/b', '@acme/c'], array_keys($report->failed));
        $this->assertStringContainsString('404', $report->failed['@acme/b']);
        $this->assertStringContainsString('registry.example', $report->failed['@acme/c']);
    }

    #[Test]
    public function a_recorded_origin_uses_its_configured_token_only_on_a_matching_origin(): void
    {
        config(['webnubs.sources.scopes' => ['@acme' => ['url' => 'https://npm.acme.test', 'token' => 'acme-token', 'tarball_hosts' => []]]]);
        $this->installed('@acme/a', '1.0.0', 'https://npm.acme.test');
        $this->installed('@acme/b', '1.0.0', 'https://other.example');
        $this->freshRegistry();
        $this->serve('@acme/a', ['1.0.0'], '1.0.0', 'https://npm.acme.test');
        $this->serve('@acme/b', ['1.0.0'], '1.0.0', 'https://other.example');

        $this->check();

        Http::assertSent(fn (Request $r) => str_starts_with($r->url(), 'https://npm.acme.test') && $r->header('Authorization') === ['Bearer acme-token']);
        Http::assertSent(fn (Request $r) => str_starts_with($r->url(), 'https://other.example') && ! $r->hasHeader('Authorization'));
    }

    #[Test]
    public function the_command_prints_what_has_a_newer_version(): void
    {
        $this->installed('@acme/w');
        $this->freshRegistry();
        $this->serve('@acme/w', ['1.0.0', '1.1.0'], '1.1.0');

        $this->artisan('webnubs:outdated')->expectsOutputToContain('@acme/w')->expectsOutputToContain('1.1.0')->assertSuccessful();
    }

    #[Test]
    public function the_command_says_when_everything_is_current(): void
    {
        $this->installed('@acme/w');
        $this->freshRegistry();
        $this->serve('@acme/w', ['1.0.0'], '1.0.0');

        $this->artisan('webnubs:outdated')->expectsOutputToContain('up to date')->assertSuccessful();
    }

    #[Test]
    public function the_command_exits_one_and_names_the_widget_that_failed(): void
    {
        $this->installed('@acme/w');
        $this->freshRegistry();
        Http::fake([self::REG.'/@acme%2Fw' => Http::response('boom', 500)]);

        $this->artisan('webnubs:outdated')->expectsOutputToContain('@acme/w')->assertExitCode(1);
    }
}
