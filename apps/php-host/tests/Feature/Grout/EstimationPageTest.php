<?php

namespace Tests\Feature\Grout;

use App\Models\ContentInstance;
use Database\Seeders\DemoContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * The estimation-demo page puts a third-party nub (webnubs-estimate) beside the MCQ.
 */
class EstimationPageTest extends TestCase
{
    use RefreshDatabase;

    private const MCQ_INTEGRITY = 'sha256-ebfec892542704dd1f8683d2334f518ff2d491dec7f5d614e2bc643e19b7d6b9';

    private const NUB_CONFIG = [
        'prompt' => 'Estimate the distance around the Earth at the equator.',
        'answer' => 40075,
        'tolerance' => 2000,
        'unit' => 'km',
    ];

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(DemoContentSeeder::class);
    }

    #[Test]
    public function the_boot_json_names_both_modules_with_their_installed_integrities(): void
    {
        $this->installMcq();
        $nub = $this->installNub();

        $boot = $this->bootJson($this->get('/content/estimation-demo')->assertOk()->getContent());

        $this->assertSame('estimation-demo', $boot['content']['contentInstanceId']);
        $this->assertCount(2, $boot['content']['widgets']);
        $this->assertSame(
            ['origin' => 'primary', 'path' => './widgets/ebfec892542704dd/webnubs-widget-mcq.js', 'integrity' => self::MCQ_INTEGRITY],
            $boot['content']['widgets'][0]['module'],
        );
        $this->assertSame(
            ['origin' => 'primary', 'path' => './widgets/'.substr(hash_file('sha256', base_path('nubs/webnubs-estimate/webnubs-estimate.js')), 0, 16).'/webnubs-estimate.js', 'integrity' => $nub],
            $boot['content']['widgets'][1]['module'],
        );
        $this->assertArrayHasKey(self::MCQ_INTEGRITY, $boot['manifest']);
        $this->assertArrayHasKey($nub, $boot['manifest']);
        $this->assertSame('estimation-earth-circumference', $boot['content']['widgets'][1]['widgetId']);
        $this->assertSame(self::NUB_CONFIG, $boot['content']['widgets'][1]['config']);
        $this->assertSame(1, $boot['content']['widgets'][1]['configVersion']);
    }

    #[Test]
    public function the_content_is_refused_in_its_placement_while_the_nub_is_not_installed(): void
    {
        $this->installMcq();

        $response = $this->get('/content/estimation-demo')
            ->assertOk()
            ->assertSee('webnubs:install');
        $this->assertStringNotContainsString('data-grout-data', $response->getContent());
    }

    #[Test]
    public function a_nub_prompt_cannot_close_the_script_element(): void
    {
        $this->installMcq();
        $this->installNub();
        $content = ContentInstance::where('public_id', 'estimation-demo')->firstOrFail();
        $widgets = $content->widgets;
        $widgets[1]['config']->prompt = '</script><script>alert(1)</script>';
        $content->update(['widgets' => $widgets]);

        $this->get('/content/estimation-demo')
            ->assertOk()
            ->assertDontSee('</script><script>alert(1)', escape: false);
    }

    #[Test]
    public function the_photosynthesis_page_still_carries_only_the_mcq(): void
    {
        $this->installMcq();
        $this->installNub();

        $boot = $this->bootJson($this->get('/content/photosynthesis-demo')->assertOk()->getContent());

        $this->assertCount(1, $boot['content']['widgets']);
        $this->assertSame('photosynthesis-inputs', $boot['content']['widgets'][0]['widgetId']);
        $this->assertSame('./widgets/ebfec892542704dd/webnubs-widget-mcq.js', $boot['content']['widgets'][0]['module']['path']);
    }

    private function installMcq(): void
    {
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

    private function installNub(): string
    {
        $integrity = (string) Integrity::ofFile(base_path('nubs/webnubs-estimate/webnubs-estimate.js'));

        InstalledModule::create([
            'path' => 'widgets/webnubs-estimate.js',
            'name' => 'test-'.basename('widgets/webnubs-estimate.js', '.js'),
            'disk' => 'public',
            'externals' => [],
            'served_path' => Installer::servedPath('widgets/webnubs-estimate.js', hash_file('sha256', base_path('nubs/webnubs-estimate/webnubs-estimate.js'))),
            'integrity' => $integrity,
            'title' => 'webnubs-estimate.js',
        ]);

        return $integrity;
    }

    /** @return array<mixed> */
    private function bootJson(string $html): array
    {
        preg_match('/<script type="application\/json" data-grout-data>(.*?)<\/script>/s', $html, $m);

        return json_decode($m[1] ?? 'null', true, flags: JSON_THROW_ON_ERROR);
    }
}
