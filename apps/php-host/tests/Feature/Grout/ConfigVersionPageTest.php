<?php

namespace Tests\Feature\Grout;

use App\Models\ContentInstance;
use Database\Seeders\DemoContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\Test;
use Tests\Feature\Grout\Concerns\InstallsSampleModules;
use Tests\TestCase;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * MIGRATE-035 on the render path. A widget entry whose `configVersion` differs from the
 * `configVersion` of its module's installed form schema makes the content invalid, and the host
 * refuses the whole page under ENVELOPE-005. The host is the enforcement point because the
 * reference viewer accepts `configVersion` in its manifest and never compares it.
 *
 * A module installed without a form schema (webnubs-estimate; FORM-001) has no installed number, and
 * that absence is never a refusal.
 */
class ConfigVersionPageTest extends TestCase
{
    use InstallsSampleModules;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(DemoContentSeeder::class);
        $this->installed = $this->installSampleModules();
    }

    /** @var array<string, InstalledModule> */
    private array $installed;

    #[Test]
    public function c1_the_manifest_carries_config_version_for_schema_bearing_modules_only(): void
    {
        $boot = $this->boot($this->get('/content/widget-gallery')->assertOk());

        foreach ($this->installed as $path => $row) {
            $entry = $boot['manifest'][(string) $row->integrity];
            if ($path === 'widgets/webnubs-estimate.js') {
                $this->assertSame(['title' => $row->title], $entry);
            } else {
                $this->assertSame(['title' => $row->title, 'configVersion' => $row->config_version], $entry, $path);
            }
        }
    }

    #[Test]
    public function c2_a_module_without_a_form_schema_never_causes_a_refusal(): void
    {
        $this->get('/content/estimation-demo')->assertOk();
    }

    #[Test]
    public function c3_an_entry_at_the_wrong_config_version_is_refused_in_its_own_placement(): void
    {
        $this->setEntry('photosynthesis-demo', 'photosynthesis-inputs', 2);

        $response = $this->get('/content/photosynthesis-demo')->assertOk();

        $body = $this->refusal($response);
        foreach (['MIGRATE-035', 'ENVELOPE-005', '"photosynthesis-inputs"', '"widgets/webnubs-widget-mcq.js"', 'configVersion 2', 'configVersion 1'] as $needle) {
            $this->assertStringContainsString($needle, $body);
        }
        $this->assertStringNotContainsString('data-grout-data', $response->getContent());
        $this->assertStringContainsString('data-grout-status data-ok="false"', $response->getContent());
    }

    #[Test]
    public function c4_a_mismatched_container_child_refuses_the_whole_content(): void
    {
        $this->setEntry('unit-review', 'unit-review-reflection', 5);

        $response = $this->get('/content/unit-review')->assertOk();
        $body = $this->refusal($response);

        $this->assertStringContainsString('MIGRATE-035', $body);
        $this->assertStringContainsString('"unit-review-reflection"', $body);
        $this->assertStringContainsString('"widgets/webnubs-widget-short-answer.js"', $body);
        $this->assertStringNotContainsString('data-grout-data', $response->getContent());
    }

    #[Test]
    public function c5_an_entry_without_a_config_version_is_refused_not_a_crash(): void
    {
        $content = ContentInstance::where('public_id', 'photosynthesis-demo')->firstOrFail();
        $widgets = $content->widgets;
        unset($widgets[0]['configVersion']);
        $content->update(['widgets' => $widgets]);

        $response = $this->get('/content/photosynthesis-demo')->assertOk();

        $this->assertStringContainsString('MIGRATE-035', $this->refusal($response));
    }

    #[Test]
    public function c5b_a_string_config_version_is_not_the_integer_installed(): void
    {
        $this->setEntry('photosynthesis-demo', 'photosynthesis-inputs', '1');

        $this->assertStringContainsString('MIGRATE-035', $this->refusal($this->get('/content/photosynthesis-demo')->assertOk()));
    }

    #[Test]
    public function c6_a_module_row_with_no_installed_config_version_compares_nothing(): void
    {
        $this->installed['widgets/webnubs-widget-mcq.js']->update(['config_version' => null]);
        $this->setEntry('photosynthesis-demo', 'photosynthesis-inputs', 7);

        $boot = $this->boot($this->get('/content/photosynthesis-demo')->assertOk());

        $this->assertSame(7, $boot['content']['widgets'][0]['configVersion']);
    }

    private function setEntry(string $publicId, string $widgetId, mixed $configVersion): void
    {
        $content = ContentInstance::where('public_id', $publicId)->firstOrFail();
        $widgets = $content->widgets;
        $found = false;
        foreach ($widgets as $i => $widget) {
            if ($widget['widgetId'] === $widgetId) {
                $widgets[$i]['configVersion'] = $configVersion;
                $found = true;
            }
        }
        $this->assertTrue($found, "{$publicId} has no widget {$widgetId}");
        $content->update(['widgets' => $widgets]);
    }

    /** The text of the page's one refused placement's status line. */
    private function refusal(TestResponse $response): string
    {
        $this->assertSame(1, preg_match('/<p data-grout-status data-ok="false">(.*?)<\/p>/s', $response->getContent(), $m), 'no refused placement');

        return html_entity_decode($m[1], ENT_QUOTES);
    }

    /** @return array<mixed> */
    private function boot(TestResponse $response): array
    {
        preg_match('/<script type="application\/json" data-grout-data>(.*?)<\/script>/s', $response->getContent(), $m);

        return json_decode($m[1] ?? 'null', true, flags: JSON_THROW_ON_ERROR);
    }
}
