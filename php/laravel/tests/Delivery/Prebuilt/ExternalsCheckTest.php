<?php

namespace Tests\Delivery\Prebuilt;

use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Delivery\ExternalsCheck;
use WebNubs\Laravel\Delivery\Prebuilt\PrebuiltSet;
use WebNubs\Laravel\Delivery\Prebuilt\PrebuiltSetRefused;
use WebNubs\Laravel\Delivery\Prebuilt\SetKind;
use WebNubs\Laravel\Delivery\Prebuilt\SetManifest;
use WebNubs\Laravel\Registry\InstallRefused;
use WebNubs\Laravel\Registry\Models\InstalledModule;
use WebNubs\Laravel\Registry\WidgetInstaller;

/** MODULE-039: the runtime supplies every specifier a module, or the player, declares. */
final class ExternalsCheckTest extends PackageTestCase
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

    private function check(): ExternalsCheck
    {
        return $this->app->make(ExternalsCheck::class);
    }

    /** A widget folder whose grout.json declares $externals, installed without a pin. */
    private function widgetFolder(string $name, array $externals): string
    {
        $dir = "{$this->base}/widget-".bin2hex(random_bytes(3));
        mkdir($dir);
        file_put_contents("{$dir}/grout.json", json_encode(self::descriptor($name, 'w.js', ['externals' => $externals])));
        file_put_contents("{$dir}/w.js", "export const w = '{$name}';");

        return $dir;
    }

    private function runtimeManifest(array $imports = ['lit' => 'lit.js']): SetManifest
    {
        return SetManifest::fromJson(SetKind::Runtime, json_encode([
            'format' => 1, 'build' => '0123456789abcdef', 'imports' => $imports, 'viewer' => 'viewer.js',
            'files' => ['lit.js' => 'sha384-x', 'viewer.js' => 'sha384-y'], 'substrates' => [], 'optional' => [],
        ]));
    }

    #[Test]
    public function missing_lists_what_the_runtime_does_not_supply(): void
    {
        $runtime = $this->runtimeManifest();

        $this->assertSame(['@nope/x'], $this->check()->missing(['lit', '@webnubs/viewer', '@nope/x'], $runtime));
        $this->assertSame([], $this->check()->missing(['lit'], $runtime));
    }

    #[Test]
    public function widget_install_with_no_runtime_passes(): void
    {
        $rows = $this->app->make(WidgetInstaller::class)->trustFolder($this->widgetFolder('@acme/free', ['@nope/x']));

        $this->assertCount(1, $rows);
    }

    #[Test]
    public function widget_declaring_an_unsupplied_external_is_refused(): void
    {
        $this->sets()->installFolder(SetKind::Runtime, $this->runtimeSet());

        try {
            $this->app->make(WidgetInstaller::class)->trustFolder($this->widgetFolder('@acme/bad', ['lit', '@nope/x']));
            $this->fail('Expected a refusal.');
        } catch (InstallRefused $e) {
            $this->assertStringContainsString('@acme/bad', $e->getMessage());
            $this->assertStringContainsString('@nope/x', $e->getMessage());
            $this->assertStringContainsString('MODULE-039', $e->getMessage());
        }
        $this->assertSame(0, InstalledModule::count());
    }

    #[Test]
    public function a_runtime_is_refused_when_only_a_retained_older_version_needs_a_missing_external(): void
    {
        $installer = $this->app->make(WidgetInstaller::class);
        $installer->trustFolder($this->widgetFolder('@acme/w', ['lit', '@nope/x']));
        // An update that no longer needs it: the first version stays installed, superseded.
        $dir = $this->widgetFolder('@acme/w', ['lit']);
        file_put_contents("{$dir}/w.js", 'export const w = "two";');
        $installer->trustFolder($dir);
        $this->assertSame(['@acme/w'], InstalledModule::current()->pluck('name')->all());

        try {
            $this->sets()->installFolder(SetKind::Runtime, $this->runtimeSet());
            $this->fail('Expected a refusal.');
        } catch (\WebNubs\Laravel\Delivery\Prebuilt\PrebuiltSetRefused $e) {
            $this->assertStringContainsString('@nope/x', $e->getMessage());
            $this->assertStringContainsString('older version', $e->getMessage());
        }
    }

    #[Test]
    public function widget_declaring_supplied_externals_installs(): void
    {
        $this->sets()->installFolder(SetKind::Runtime, $this->runtimeSet());

        $rows = $this->app->make(WidgetInstaller::class)->trustFolder($this->widgetFolder('@acme/ok', ['lit', '@webnubs/widget-base', '@webnubs/viewer']));

        $this->assertCount(1, $rows);
    }

    #[Test]
    public function runtime_dropping_a_declared_external_is_refused_naming_module_and_specifier(): void
    {
        $one = $this->sets()->installFolder(SetKind::Runtime, $this->runtimeSet('one'));
        $this->app->make(WidgetInstaller::class)->trustFolder($this->widgetFolder('@acme/needs-base', ['@webnubs/widget-base']));

        try {
            $this->sets()->installFolder(SetKind::Runtime, $this->runtimeSet('two', ['lit' => 'lit.js']));
            $this->fail('Expected a refusal.');
        } catch (PrebuiltSetRefused $e) {
            $this->assertStringContainsString('widgets/w.js', $e->getMessage());
            $this->assertStringContainsString('@acme/needs-base', $e->getMessage());
            $this->assertStringContainsString('@webnubs/widget-base', $e->getMessage());
        }
        $this->assertSame($one->build, $this->app->make(\WebNubs\Laravel\Delivery\Prebuilt\ActiveSets::class)->runtime()?->build);
    }

    #[Test]
    public function runtime_dropping_what_the_active_player_needs_is_refused(): void
    {
        $this->sets()->installFolder(SetKind::Runtime, $this->runtimeSet('one'));
        $this->sets()->installFolder(SetKind::Player, $this->playerSet());

        $this->expectException(PrebuiltSetRefused::class);
        $this->expectExceptionMessage('@webnubs/widget-base');
        $this->sets()->installFolder(SetKind::Runtime, $this->runtimeSet('two', ['lit' => 'lit.js']));
    }

    #[Test]
    public function player_with_data_format_2_is_refused(): void
    {
        $this->sets()->installFolder(SetKind::Runtime, $this->runtimeSet());
        $old = $this->sets()->installFolder(SetKind::Player, $this->playerSet('one'));

        try {
            $this->sets()->installFolder(SetKind::Player, $this->playerSet('two', dataFormat: 2));
            $this->fail('Expected a refusal.');
        } catch (PrebuiltSetRefused $e) {
            $this->assertStringContainsString('dataFormat', $e->getMessage());
        }
        $this->assertSame($old->build, $this->app->make(\WebNubs\Laravel\Delivery\Prebuilt\ActiveSets::class)->player()?->build);
    }

    #[Test]
    public function player_needing_a_specifier_the_runtime_lacks_is_refused(): void
    {
        $this->sets()->installFolder(SetKind::Runtime, $this->runtimeSet());

        try {
            $this->sets()->installFolder(SetKind::Player, $this->playerSet(externals: ['@webnubs/viewer', '@webnubs/missing']));
            $this->fail('Expected a refusal.');
        } catch (PrebuiltSetRefused $e) {
            $this->assertStringContainsString('@webnubs/missing', $e->getMessage());
        }
    }

    #[Test]
    public function a_player_installs_before_any_runtime(): void
    {
        $record = $this->sets()->installFolder(SetKind::Player, $this->playerSet());

        $this->assertTrue($record->active);
    }
}
