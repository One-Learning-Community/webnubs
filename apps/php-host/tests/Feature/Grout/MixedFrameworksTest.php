<?php

namespace Tests\Feature\Grout;

use Database\Seeders\MixedFrameworksDemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use stdClass;
use Tests\Feature\Grout\Concerns\InstallsSampleModules;
use Tests\TestCase;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * `/content/mixed-frameworks-demo`: a Lit container running a Lit true-false and a Solid
 * true-false as its steps. This is the server half of the proof that widgets from two
 * frameworks share a page through the protocol: the page renders, every module is installed,
 * the import map carries each substrate once, and the container lists both steps.
 *
 * Gating and the aggregate score across the two frameworks are run-time behaviour in the
 * viewer; this host has no browser test layer, so the Chrome walk covers them.
 */
class MixedFrameworksTest extends TestCase
{
    use InstallsSampleModules;
    use RefreshDatabase;

    private const LIT = 'widgets/webnubs-widget-true-false.js';

    private const SOLID = 'widgets/webnubs-widget-true-false-solid.js';

    protected function setUp(): void
    {
        parent::setUp();

        $this->installSampleModules();
        foreach ([self::LIT => 'True or false', self::SOLID => 'True or false, built with Solid'] as $path => $title) {
            $hex = hash('sha256', 'fixture:'.$path);
            InstalledModule::create([
                'path' => $path,
                'name' => 'test-'.basename($path, '.js'),
                'disk' => 'public',
                'externals' => [],
                'served_path' => Installer::servedPath($path, $hex),
                'integrity' => 'sha256-'.$hex,
                'title' => $title,
                'config_version' => 1,
            ]);
        }
        $this->seed(MixedFrameworksDemoSeeder::class);
    }

    #[Test]
    public function the_page_renders_and_every_module_it_names_is_installed(): void
    {
        $html = $this->get('/content/mixed-frameworks-demo')->assertOk()->getContent();

        $widgets = $this->boot($html)->content->widgets;
        $this->assertSame(['mixed-steps', 'mixed-lit-true-false', 'mixed-solid-true-false'], array_map(fn (stdClass $w) => $w->widgetId, $widgets));
        foreach ($widgets as $widget) {
            $installed = InstalledModule::where('served_path', substr($widget->module->path, 2))->first();
            $this->assertNotNull($installed, "{$widget->widgetId}: {$widget->module->path} is an installed module");
            $this->assertSame((string) $installed->integrity, $widget->module->integrity);
        }
        $this->assertSame(
            [self::LIT, self::SOLID],
            array_map(fn (stdClass $w) => InstalledModule::where('served_path', substr($w->module->path, 2))->sole()->path, array_slice($widgets, 1)),
        );
    }

    #[Test]
    public function the_import_map_carries_both_substrates_exactly_once(): void
    {
        $html = $this->get('/content/mixed-frameworks-demo')->assertOk()->getContent();

        $this->assertSame(1, preg_match_all('/<script type="importmap"/', $html));
        preg_match('/<script type="importmap" nonce="[^"]+">(.*?)<\/script>/s', $html, $m);
        $raw = $m[1];
        $imports = json_decode($raw, true, flags: JSON_THROW_ON_ERROR)['imports'];

        foreach (['lit', 'solid-js'] as $substrate) {
            $this->assertArrayHasKey($substrate, $imports);
            $this->assertSame(1, substr_count($raw, '"'.$substrate.'":'), "{$substrate} is mapped once");
        }
        $this->assertNotSame($imports['lit'], $imports['solid-js']);
    }

    #[Test]
    public function the_container_lists_both_steps_in_order_and_gates_the_solid_one_on_the_lit_one(): void
    {
        $container = $this->boot($this->get('/content/mixed-frameworks-demo')->assertOk()->getContent())->content->widgets[0];

        $this->assertSame(['mixed-lit-true-false', 'mixed-solid-true-false'], array_map(fn (stdClass $s) => $s->childWidgetId, $container->slots));
        $this->assertSame('mean', $container->aggregationPolicy);
        $this->assertSame(
            '[{"slotId":"solid-step","observedSlotId":"lit-step","aspect":"responded","equals":true}]',
            json_encode($container->gates, JSON_UNESCAPED_SLASHES),
        );
        $this->assertSame('{"steps":[{"slot":"lit-step"},{"slot":"solid-step"}]}', json_encode($container->config, JSON_UNESCAPED_SLASHES));
    }

    private function boot(string $html): stdClass
    {
        $this->assertSame(1, preg_match('/<script type="application\/json" data-grout-data>(.*?)<\/script>/s', $html, $m));

        return json_decode($m[1], false, 512, JSON_THROW_ON_ERROR);
    }
}
