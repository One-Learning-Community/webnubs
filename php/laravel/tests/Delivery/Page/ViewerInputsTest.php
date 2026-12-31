<?php

namespace Tests\Delivery\Page;

use Illuminate\Support\Collection;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Delivery\Content\PublishedContent;
use WebNubs\Laravel\Delivery\Page\ConfigVersionMismatch;
use WebNubs\Laravel\Delivery\Page\HostThemes;
use WebNubs\Laravel\Delivery\Page\ModuleNotInstalled;
use WebNubs\Laravel\Delivery\Page\ViewerInputs;

/**
 * Ported from grout-host's ContentConfigTest, ConfigVersionPageTest and WidgetThemeViewerTest, with
 * the page and database parts removed: this is the inputs `createViewer` takes, from an envelope.
 */
final class ViewerInputsTest extends PackageTestCase
{
    use PreparesPages;

    private const FLAGS = JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE;

    protected function setUp(): void
    {
        parent::setUp();
        $this->preparePages(runtime: false, player: false);
    }

    protected function tearDown(): void
    {
        $this->tearDownDistributionRoots();
        parent::tearDown();
    }

    private function inputs(): ViewerInputs
    {
        return $this->app->make(ViewerInputs::class);
    }

    private function content(string $widgets, string $id = 'c'): PublishedContent
    {
        return new PublishedContent($id, json_decode(self::envelope($widgets), false, flags: JSON_THROW_ON_ERROR));
    }

    /** @return array<string, array{string}> */
    public static function configs(): array
    {
        return [
            'empty object' => ['{}'],
            'numeric-keyed object' => ['{"0":"z"}'],
            'nested empty objects' => ['{"a":{},"b":[{}],"c":{"d":{},"e":[]}}'],
            'empty array' => ['[]'],
        ];
    }

    #[Test]
    #[DataProvider('configs')]
    public function config_reaches_the_viewer_exactly_as_authored(string $authored): void
    {
        $this->installModule('widgets/mcq.js');

        $inputs = $this->inputs()->forContent($this->content('['.self::entry(config: $authored).']'));

        $this->assertSame($authored, json_encode($inputs['content']['widgets'][0]['config'], self::FLAGS));
    }

    #[Test]
    public function the_inputs_are_origins_manifest_tokens_and_the_resolved_content(): void
    {
        $module = $this->installModule('widgets/mcq.js');

        $inputs = $this->inputs()->forContent($this->content('['.self::entry().']', 'estimation-demo'));

        $this->assertSame(['origins', 'manifest', 'tokens', 'content'], array_keys($inputs));
        $this->assertSame(['primary' => self::ASSETS.'/'], $inputs['origins']);
        $this->assertSame(['title' => $module->title, 'configVersion' => 1], $inputs['manifest'][(string) $module->integrity]);
        $this->assertEquals((object) [], $inputs['tokens']);
        $this->assertSame(1, $inputs['content']['schemaVersion']);
        $this->assertSame('estimation-demo', $inputs['content']['contentInstanceId']);
        $this->assertSame([
            'origin' => 'primary',
            'path' => './'.$module->served_path,
            'integrity' => (string) $module->integrity,
        ], $inputs['content']['widgets'][0]['module']);
        $this->assertSame('w', $inputs['content']['widgets'][0]['widgetId']);
    }

    #[Test]
    public function a_module_installed_without_a_form_schema_has_no_config_version_in_the_manifest(): void
    {
        $module = $this->installModule('widgets/mcq.js', configVersion: null);

        $inputs = $this->inputs()->forContent($this->content('['.self::entry(configVersion: 7).']'));

        $this->assertSame(['title' => $module->title], $inputs['manifest'][(string) $module->integrity]);
        $this->assertSame(7, $inputs['content']['widgets'][0]['configVersion']);
    }

    #[Test]
    public function the_manifest_carries_declared_tokens(): void
    {
        $module = $this->installModule('widgets/mcq.js');
        $module->update(['tokens' => [['name' => '--wn-accent', 'syntax' => '<color>', 'default' => null]]]);

        $inputs = $this->inputs()->forContent($this->content('['.self::entry().']'));

        $this->assertSame([['name' => '--wn-accent', 'syntax' => '<color>', 'default' => null]], $inputs['manifest'][(string) $module->integrity]['tokens']);
    }

    #[Test]
    public function a_module_that_is_not_installed_is_named(): void
    {
        $this->expectException(ModuleNotInstalled::class);
        $this->expectExceptionMessage('Widget "w" names module "widgets/mcq.js", which is not installed');

        $this->inputs()->forContent($this->content('['.self::entry().']'));
    }

    #[Test]
    public function a_module_without_a_derived_served_path_is_refused(): void
    {
        $this->installModule('widgets/mcq.js', servedPath: 'widgets/elsewhere/mcq.js');

        $this->expectException(ModuleNotInstalled::class);
        $this->expectExceptionMessage('no content-addressed served path');

        $this->inputs()->forContent($this->content('['.self::entry().']'));
    }

    #[Test]
    public function an_entry_at_the_wrong_config_version_is_refused_naming_the_rules(): void
    {
        $this->installModule('widgets/mcq.js');

        try {
            $this->inputs()->forContent($this->content('['.self::entry('photosynthesis-inputs', configVersion: 2).']'));
            $this->fail('expected a ConfigVersionMismatch');
        } catch (ConfigVersionMismatch $e) {
            foreach (['MIGRATE-035', 'ENVELOPE-005', '"photosynthesis-inputs"', '"widgets/mcq.js"', 'configVersion 2', 'configVersion 1'] as $needle) {
                $this->assertStringContainsString($needle, $e->getMessage());
            }
            $this->assertSame('photosynthesis-inputs', $e->widgetId);
        }
    }

    #[Test]
    public function an_entry_without_a_config_version_is_refused_not_a_crash(): void
    {
        $this->installModule('widgets/mcq.js');

        $this->expectException(ConfigVersionMismatch::class);
        $this->expectExceptionMessage('no configVersion');

        $this->inputs()->forContent($this->content('[{"widgetId":"w","module":"widgets/mcq.js","config":{}}]'));
    }

    #[Test]
    public function a_string_config_version_is_not_the_integer_installed(): void
    {
        $this->installModule('widgets/mcq.js');

        $this->expectException(ConfigVersionMismatch::class);

        $this->inputs()->forContent($this->content('['.self::entry(configVersion: '1').']'));
    }

    #[Test]
    public function a_module_row_with_no_installed_config_version_compares_nothing(): void
    {
        $this->installModule('widgets/mcq.js', configVersion: null);

        $inputs = $this->inputs()->forContent($this->content('['.self::entry(configVersion: 7).']'));

        $this->assertSame(7, $inputs['content']['widgets'][0]['configVersion']);
    }

    #[Test]
    public function a_mismatched_child_in_a_container_refuses_the_content(): void
    {
        $this->installModule('widgets/mcq.js');
        $this->installModule('widgets/unit.js');

        $this->expectException(ConfigVersionMismatch::class);
        $this->expectExceptionMessage('"unit-reflection"');

        $this->inputs()->forContent($this->content('['.self::entry('unit', 'widgets/unit.js').','.self::entry('unit-reflection', 'widgets/mcq.js', 5).']'));
    }

    #[Test]
    public function an_exempt_widget_skips_the_config_version_comparison_and_the_rest_do_not(): void
    {
        $this->installModule('widgets/mcq.js');
        $entries = $this->content('['.self::entry('edited', configVersion: 9).','.self::entry('other', configVersion: 1).']')->widgets();

        $inputs = $this->inputs()->forEntries('c', 1, $entries, true, ['edited']);

        $this->assertSame(9, $inputs['content']['widgets'][0]['configVersion']);

        $this->expectException(ConfigVersionMismatch::class);
        $this->inputs()->forEntries('c', 1, $entries, true);
    }

    #[Test]
    public function without_the_comparison_a_stale_entry_resolves(): void
    {
        $this->installModule('widgets/mcq.js');
        $entries = $this->content('['.self::entry(configVersion: 9).']')->widgets();

        $inputs = $this->inputs()->forEntries('c', 4, $entries, false);

        $this->assertSame(4, $inputs['content']['schemaVersion']);
        $this->assertSame(9, $inputs['content']['widgets'][0]['configVersion']);
    }

    #[Test]
    public function container_keys_and_entry_tokens_are_copied_only_when_present(): void
    {
        $this->installModule('widgets/mcq.js');
        $with = '{"widgetId":"c","module":"widgets/mcq.js","configVersion":1,"config":{},"slots":[],"aggregationPolicy":null,"gates":[{"x":1}],"tokens":{"--a":"1px"}}';

        $widgets = $this->inputs()->forContent($this->content("[{$with},".self::entry('plain').']'))['content']['widgets'];

        $this->assertSame(['widgetId', 'module', 'config', 'configVersion', 'slots', 'aggregationPolicy', 'gates', 'tokens'], array_keys($widgets[0]));
        $this->assertSame([], $widgets[0]['slots']);
        $this->assertNull($widgets[0]['aggregationPolicy']);
        $this->assertSame(['widgetId', 'module', 'config', 'configVersion'], array_keys($widgets[1]));
    }

    #[Test]
    public function the_host_themes_are_the_tokens_option(): void
    {
        $this->installModule('widgets/mcq.js');
        $this->app->instance(HostThemes::class, new class implements HostThemes
        {
            public function for(Collection $installed): object
            {
                return (object) [(string) $installed->get('widgets/mcq.js')->integrity => ['values' => (object) ['--wn-accent' => '#aa0000'], 'authorTheming' => false]];
            }
        });

        $inputs = $this->inputs()->forContent($this->content('['.self::entry().']'));

        $integrity = (string) \WebNubs\Laravel\Registry\Models\InstalledModule::where('path', 'widgets/mcq.js')->firstOrFail()->integrity;
        $this->assertSame('{"'.$integrity.'":{"values":{"--wn-accent":"#aa0000"},"authorTheming":false}}', json_encode($inputs['tokens']));
    }

    #[Test]
    public function with_no_host_themes_tokens_encodes_as_an_empty_object(): void
    {
        $this->installModule('widgets/mcq.js');

        $inputs = $this->inputs()->forContent($this->content('['.self::entry().']'));

        $this->assertSame('{}', json_encode($inputs['tokens']));
    }

    #[Test]
    public function the_origin_follows_the_assets_url(): void
    {
        config(['webnubs.delivery.assets_url' => 'https://cdn.example/grout/']);
        $this->installModule('widgets/mcq.js');

        $this->assertSame(['primary' => 'https://cdn.example/grout/'], $this->inputs()->forContent($this->content('['.self::entry().']'))['origins']);
    }

    #[Test]
    public function an_envelope_with_no_integer_schema_version_is_refused(): void
    {
        $this->expectException(\InvalidArgumentException::class);
        $this->expectExceptionMessage('"c"');

        $this->inputs()->forContent(new PublishedContent('c', (object) ['widgets' => []]));
    }

    #[Test]
    public function what_the_editor_saved_renders_with_its_empty_settings_still_an_object(): void
    {
        $module = $this->installModule('widgets/mcq.js');
        $content = PublishedContent::fromDocument('demo', '{"widgets":['.self::pinnedEntry($module).']}');

        $inputs = $this->app->make(ViewerInputs::class)->forContent($content);

        $this->assertSame('{}', json_encode($inputs['content']['widgets'][0]['config']));
    }
}
