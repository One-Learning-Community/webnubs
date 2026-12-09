<?php

namespace Tests\Feature\Grout;

use App\Models\ContentInstance;
use Database\Seeders\DemoContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use stdClass;
use Tests\Feature\Grout\Concerns\InstallsSampleModules;
use Tests\TestCase;

/**
 * The widget-gallery page: one of each leaf, top level, each with its installed integrity.
 */
class WidgetGalleryPageTest extends TestCase
{
    use InstallsSampleModules;
    use RefreshDatabase;

    private const FLAGS = JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR;

    private const CONTAINER_KEYS = ['slots', 'aggregationPolicy', 'unattemptedChildPolicy', 'gates'];

    private const ORDER = [
        'gallery-flashcard',
        'gallery-ordering',
        'gallery-rating',
        'gallery-short-answer',
        'gallery-mcq',
        'gallery-estimate',
    ];

    #[Test]
    public function the_gallery_renders_six_leaves_in_order_with_installed_integrities(): void
    {
        $this->seed(DemoContentSeeder::class);
        $installed = $this->installSampleModules();

        $boot = $this->bootJson($this->get('/content/widget-gallery')->assertOk()->getContent());
        $stored = json_decode(
            ContentInstance::where('public_id', 'widget-gallery')->firstOrFail()->getRawOriginal('widgets'),
            false, 512, JSON_THROW_ON_ERROR,
        );

        $this->assertSame(self::ORDER, array_map(fn (stdClass $w) => $w->widgetId, $boot->content->widgets));
        $this->assertCount(6, $stored);

        foreach ($boot->content->widgets as $i => $entry) {
            $row = $installed[$stored[$i]->module];
            $this->assertSame((string) $row->integrity, $entry->module->integrity, $entry->widgetId);
            $this->assertSame('./'.$row->served_path, $entry->module->path, $entry->widgetId);
            $this->assertTrue(property_exists($boot->manifest, (string) $row->integrity), $entry->widgetId);
            $this->assertSame(json_encode($stored[$i]->config, self::FLAGS), json_encode($entry->config, self::FLAGS), $entry->widgetId);
            $this->assertSame(1, $entry->configVersion);

            foreach (self::CONTAINER_KEYS as $key) {
                $this->assertFalse(property_exists($entry, $key), "{$entry->widgetId} gained {$key}");
            }
        }

        $this->assertSame(
            [
                'widgets/webnubs-widget-flashcard.js',
                'widgets/webnubs-widget-ordering.js',
                'widgets/webnubs-widget-rating.js',
                'widgets/webnubs-widget-short-answer.js',
                'widgets/webnubs-widget-mcq.js',
                'widgets/webnubs-estimate.js',
            ],
            array_map(fn (stdClass $w) => $w->module, $stored),
        );
    }

    #[Test]
    public function seeding_twice_leaves_four_content_instances_and_the_estimation_demo_unchanged(): void
    {
        $this->seed(DemoContentSeeder::class);
        $this->seed(DemoContentSeeder::class);

        $this->assertSame(
            ['estimation-demo', 'photosynthesis-demo', 'unit-review', 'widget-gallery'],
            ContentInstance::orderBy('public_id')->pluck('public_id')->all(),
        );

        $estimation = ContentInstance::where('public_id', 'estimation-demo')->firstOrFail()->widgets;
        $this->assertSame(
            [
                'prompt' => 'Estimate the distance around the Earth at the equator.',
                'answer' => 40075,
                'tolerance' => 2000,
                'unit' => 'km',
            ],
            get_object_vars($estimation[1]['config']),
        );
    }

    private function bootJson(string $html): stdClass
    {
        $this->assertSame(1, preg_match('/<script type="application\/json" id="grout-data">(.*?)<\/script>/s', $html, $m));

        return json_decode($m[1], false, 512, JSON_THROW_ON_ERROR);
    }
}
