<?php

namespace Tests\Feature\Grout;

use App\Models\ContentInstance;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use stdClass;
use Tests\TestCase;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * Authored `config` reaches the page's grout-data exactly as authored. The `array` cast decoded
 * assoc, so `{}` became `[]` and `{"0":"z"}` became `["z"]`: the widget received a value
 * nobody authored.
 */
class ContentConfigTest extends TestCase
{
    use RefreshDatabase;

    private const MCQ_INTEGRITY = 'sha256-ebfec892542704dd1f8683d2334f518ff2d491dec7f5d614e2bc643e19b7d6b9';

    private const FLAGS = JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE;

    protected function setUp(): void
    {
        parent::setUp();

        InstalledModule::create([
            'path' => 'widgets/webnubs-widget-mcq.js',
            'name' => 'test-'.basename('widgets/webnubs-widget-mcq.js', '.js'),
            'disk' => 'public',
            'externals' => [],
            'served_path' => Installer::servedPath('widgets/webnubs-widget-mcq.js', Integrity::parse(self::MCQ_INTEGRITY)->digest),
            'integrity' => self::MCQ_INTEGRITY,
            'title' => 'Multiple choice question',
        ]);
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
    public function config_written_as_json_text_reaches_the_page_unchanged(string $authored): void
    {
        $this->insertRaw('config-case', '[{"widgetId":"w","module":"widgets/webnubs-widget-mcq.js","configVersion":1,"config":'.$authored.'}]');

        $this->assertSame($authored, $this->pageConfig('config-case'));
    }

    #[Test]
    #[DataProvider('configs')]
    public function config_written_through_the_model_reaches_the_page_unchanged(string $authored): void
    {
        ContentInstance::create([
            'public_id' => 'config-case',
            'title' => 'Config case',
            'schema_version' => 1,
            'widgets' => [[
                'widgetId' => 'w',
                'module' => 'widgets/webnubs-widget-mcq.js',
                'configVersion' => 1,
                'config' => json_decode($authored),
            ]],
        ]);

        $this->assertSame($authored, $this->pageConfig('config-case'));
    }

    #[Test]
    public function an_update_from_an_empty_array_to_an_empty_object_persists(): void
    {
        // The built-in object/collection casts compare assoc-decoded values, so [] and {}
        // look equal and this update would be silently dropped.
        $this->insertRaw('config-case', '[{"widgetId":"w","module":"widgets/webnubs-widget-mcq.js","configVersion":1,"config":[]}]');

        $content = ContentInstance::where('public_id', 'config-case')->firstOrFail();
        $widgets = $content->widgets;
        $widgets[0]['config'] = new stdClass;
        $content->widgets = $widgets;
        $content->save();

        $this->assertStringContainsString('"config":{}', DB::table('content_instances')->where('public_id', 'config-case')->value('widgets'));
        $this->assertSame('{}', $this->pageConfig('config-case'));
    }

    #[Test]
    public function entries_are_still_read_as_arrays_and_has_widget_is_still_strict(): void
    {
        $this->insertRaw('numeric-id', '[{"widgetId":1,"module":"widgets/webnubs-widget-mcq.js","configVersion":3,"config":{}}]');
        $this->insertRaw('string-id', '[{"widgetId":"1","module":"widgets/webnubs-widget-mcq.js","configVersion":1,"config":{}}]');

        $numeric = ContentInstance::where('public_id', 'numeric-id')->firstOrFail();
        $string = ContentInstance::where('public_id', 'string-id')->firstOrFail();

        $this->assertSame(1, $numeric->widgets[0]['widgetId']);
        $this->assertSame(3, $numeric->widgets[0]['configVersion']);
        $this->assertFalse($numeric->hasWidget('1'));
        $this->assertTrue($string->hasWidget('1'));
    }

    private function insertRaw(string $publicId, string $widgets): void
    {
        DB::table('content_instances')->insert([
            'public_id' => $publicId,
            'title' => $publicId,
            'schema_version' => 1,
            'widgets' => $widgets,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    /** The first widget's config in the page's grout-data, decoded in OBJECT mode and re-encoded. */
    private function pageConfig(string $publicId): string
    {
        $html = $this->get("/content/{$publicId}")->assertOk()->getContent();
        preg_match('/<script type="application\/json" id="grout-data">(.*?)<\/script>/s', $html, $m);
        $boot = json_decode($m[1] ?? 'null', false, flags: JSON_THROW_ON_ERROR);

        return json_encode($boot->content->widgets[0]->config, self::FLAGS);
    }
}
