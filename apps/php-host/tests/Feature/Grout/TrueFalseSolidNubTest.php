<?php

namespace Tests\Feature\Grout;

use App\Models\ContentInstance;
use Database\Seeders\TrueFalseDemoSeeder;
use Database\Seeders\TrueFalseSolidDemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Tests\Feature\Grout\Concerns\ComposesContent;
use Tests\TestCase;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * webnubs-widget-true-false-solid, the Solid build of true-false, in this host: seeded as
 * `true-false-solid-demo` with the Lit widget's own config. The module row is a fixture, as in
 * TrueFalseNubTest; the page test asserts that the page emits what the install record says.
 */
class TrueFalseSolidNubTest extends TestCase
{
    use ComposesContent;
    use RefreshDatabase;

    private const NUB = 'widgets/webnubs-widget-true-false-solid.js';

    private InstalledModule $nub;

    protected function setUp(): void
    {
        parent::setUp();

        $this->setUpAuthoring();
        $this->authorWorld();
        $hex = hash('sha256', 'fixture:'.self::NUB);
        $this->nub = InstalledModule::create([
            'path' => self::NUB,
            'name' => 'test-'.basename(self::NUB, '.js'),
            'disk' => 'public',
            'externals' => [],
            'served_path' => Installer::servedPath(self::NUB, $hex),
            'integrity' => 'sha256-'.$hex,
            'title' => 'True or false, built with Solid',
            'config_version' => 1,
        ]);
        $this->attachDistribution($this->nub, 'true-false-solid');
    }

    protected function tearDown(): void
    {
        ContentInstance::flushEventListeners();
        $this->tearDownAuthoring();

        parent::tearDown();
    }

    #[Test]
    public function the_seeder_creates_only_its_own_row_idempotently_with_the_lit_widgets_config(): void
    {
        $this->seed(TrueFalseDemoSeeder::class);
        $others = DB::table('content_instances')->where('public_id', '!=', 'true-false-solid-demo')->orderBy('id')->get()->map(fn ($r) => (array) $r)->all();
        $this->assertNotEmpty($others);

        $this->seed(TrueFalseSolidDemoSeeder::class);
        $first = DB::table('content_instances')->where('public_id', 'true-false-solid-demo')->sole();
        $this->seed(TrueFalseSolidDemoSeeder::class);
        $second = DB::table('content_instances')->where('public_id', 'true-false-solid-demo')->sole();

        $this->assertSame($first->id, $second->id);
        $this->assertSame($first->widgets, $second->widgets);
        $this->assertSame($others, DB::table('content_instances')->where('public_id', '!=', 'true-false-solid-demo')->orderBy('id')->get()->map(fn ($r) => (array) $r)->all());

        $solid = json_decode($second->widgets, false, 512, JSON_THROW_ON_ERROR);
        $lit = json_decode(DB::table('content_instances')->where('public_id', 'true-false-demo')->sole()->widgets, false, 512, JSON_THROW_ON_ERROR);
        $this->assertCount(1, $solid);
        $this->assertSame(self::NUB, $solid[0]->module);
        $this->assertSame(
            json_encode($lit[0]->config, self::JSON_FLAGS),
            json_encode($solid[0]->config, self::JSON_FLAGS),
            'the Solid page carries the Lit page\'s config, byte for byte',
        );
    }

    #[Test]
    public function the_seeded_page_renders_the_solid_entry_and_maps_solid_next_to_lit(): void
    {
        $this->seed(TrueFalseSolidDemoSeeder::class);

        $html = $this->get('/content/true-false-solid-demo')->assertOk()->getContent();

        preg_match('/<script type="application\/json" id="grout-data">(.*?)<\/script>/s', $html, $boot);
        $entry = json_decode($boot[1], false, 512, JSON_THROW_ON_ERROR)->content->widgets[0];
        $this->assertSame('boiling-point-statement-solid', $entry->widgetId);
        $this->assertSame('./'.$this->nub->served_path, $entry->module->path);
        $this->assertSame((string) $this->nub->integrity, $entry->module->integrity);

        preg_match('/<script type="importmap" nonce="[^"]+">(.*?)<\/script>/s', $html, $map);
        $imports = json_decode($map[1], true, flags: JSON_THROW_ON_ERROR)['imports'];
        foreach (['solid-js', 'solid-js/web', '@webnubs/widget-base/solid', 'lit'] as $specifier) {
            $this->assertArrayHasKey($specifier, $imports);
        }
    }

    #[Test]
    public function the_database_seeder_runs_the_solid_seeder(): void
    {
        $source = (string) file_get_contents(database_path('seeders/DatabaseSeeder.php'));

        $this->assertStringContainsString('TrueFalseSolidDemoSeeder::class', $source);
        $this->assertGreaterThan(strpos($source, 'TrueFalseDemoSeeder::class'), strpos($source, 'TrueFalseSolidDemoSeeder::class'));
    }
}
