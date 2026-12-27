<?php

namespace Tests\Feature\Grout;

use App\Grout\Authoring\ContentComposer;
use App\Models\ContentInstance;
use Database\Seeders\DemoContentSeeder;
use Database\Seeders\FillBlanksDemoSeeder;
use Database\Seeders\AudioDemoSeeder;
use Database\Seeders\ImageHotspotsDemoSeeder;
use Database\Seeders\MatchingDemoSeeder;
use Database\Seeders\MixedFrameworksDemoSeeder;
use Database\Seeders\NestedDemoSeeder;
use Database\Seeders\TrueFalseDemoSeeder;
use Database\Seeders\TrueFalseSolidDemoSeeder;
use Database\Seeders\VideoDemoSeeder;
use Database\Seeders\VideoFileDemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Tests\Feature\Grout\Concerns\AuthorsContent;
use Tests\TestCase;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * Every seeded content passes the check the author page's save runs on it: the host's own rules,
 * the structure, the gates, each container's agreement with its slots (ENVELOPE-048, from the
 * slot fields each widget's real form schema records at install) and each widget's settings.
 * A seeded demo an author opens and saves unchanged is never refused.
 */
class SeededContentCheckTest extends TestCase
{
    use AuthorsContent;
    use RefreshDatabase;

    /** Every sample widget a seeder names, by its directory under widgets/. */
    private const WIDGETS = ['audio', 'container', 'fill-blanks', 'flashcard', 'image-hotspots', 'matching', 'mcq', 'ordering', 'rating', 'short-answer', 'true-false', 'true-false-solid', 'video'];

    protected function setUp(): void
    {
        parent::setUp();

        $this->setUpAuthoring();
    }

    protected function tearDown(): void
    {
        $this->tearDownAuthoring();

        parent::tearDown();
    }

    #[Test]
    public function every_seeded_content_passes_the_hosts_whole_document_check(): void
    {
        foreach ([DemoContentSeeder::class, TrueFalseDemoSeeder::class, TrueFalseSolidDemoSeeder::class, FillBlanksDemoSeeder::class,
            MatchingDemoSeeder::class, ImageHotspotsDemoSeeder::class, AudioDemoSeeder::class, MixedFrameworksDemoSeeder::class, VideoDemoSeeder::class, NestedDemoSeeder::class, VideoFileDemoSeeder::class] as $seeder) {
            $this->seed($seeder);
        }
        foreach (self::WIDGETS as $widget) {
            $this->attachDistribution(self::installed("widgets/webnubs-widget-{$widget}.js"), $widget);
        }
        self::installed('widgets/webnubs-estimate.js');

        $checked = 0;
        foreach (ContentInstance::orderBy('id')->get() as $content) {
            $problems = app(ContentComposer::class)->check($content->widgets, $content->metadata);
            $this->assertSame([], $problems, "{$content->public_id}: ".json_encode($problems, JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT));
            $checked++;
        }
        $this->assertGreaterThanOrEqual(9, $checked, 'the demos were seeded');
    }

    #[Test]
    public function the_check_is_not_vacuous_a_stepper_whose_steps_lack_a_slot_is_refused(): void
    {
        $this->seed(NestedDemoSeeder::class);
        foreach (self::WIDGETS as $widget) {
            $this->attachDistribution(self::installed("widgets/webnubs-widget-{$widget}.js"), $widget);
        }
        $widgets = ContentInstance::where('public_id', 'nested-demo')->sole()->widgets;
        $widgets[0]['config'] = (object) ['steps' => []];

        $problems = app(ContentComposer::class)->check($widgets);

        $this->assertSame('envelope:config-slot-missing', $problems[0]['rule'] ?? null);
    }

    private static function installed(string $path): InstalledModule
    {
        $hex = hash('sha256', 'fixture:'.$path);

        return InstalledModule::create([
            'path' => $path,
            'name' => 'test-'.basename($path, '.js'),
            'disk' => 'public',
            'externals' => [],
            'served_path' => Installer::servedPath($path, $hex),
            'integrity' => 'sha256-'.$hex,
            'title' => basename($path),
            'config_version' => null,
        ]);
    }
}
