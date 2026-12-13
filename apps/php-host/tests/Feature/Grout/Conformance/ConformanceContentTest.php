<?php

namespace Tests\Feature\Grout\Conformance;

use App\Models\ContentInstance;
use Database\Seeders\ConformanceContentSeeder;
use Database\Seeders\DemoContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\Test;
use RuntimeException;
use Tests\Feature\Grout\Concerns\InstallsSampleModules;
use Tests\Feature\Grout\Concerns\SendsGroutBearer;
use Tests\TestCase;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * The content the host conformance tier's probe is mounted in (D-08).
 *
 * Four instances served by the REAL content route and layout, gated exactly as authoring is:
 * unless `grout.conformance.enabled` is strictly true they do not exist on any route, and the
 * content index never lists them either way.
 */
class ConformanceContentTest extends TestCase
{
    use InstallsSampleModules;
    use RefreshDatabase;
    use SendsGroutBearer;

    private const CASES = ['channel', 'state-budget', 'state-keying-a', 'state-keying-b'];

    private const PROBE = 'widgets/grout-host-probe.js';

    protected function setUp(): void
    {
        parent::setUp();

        config(['grout.conformance.enabled' => true]);
        $this->seed(DemoContentSeeder::class);
        $this->seed(ConformanceContentSeeder::class);
        $this->installSampleModules();

        $probe = base_path('conformance/grout-host-probe.js');
        InstalledModule::create([
            'path' => self::PROBE,
            'name' => 'test-'.basename(self::PROBE, '.js'),
            'disk' => 'public',
            'externals' => [],
            'served_path' => Installer::servedPath(self::PROBE, hash_file('sha256', $probe)),
            'integrity' => (string) Integrity::ofFile($probe),
            'title' => 'grout-host-probe.js',
        ]);
    }

    #[Test]
    public function each_case_is_served_by_the_real_content_and_operator_pages_when_enabled(): void
    {
        foreach (self::CASES as $case) {
            $html = $this->get("/content/grout-conformance-{$case}")->assertOk()->getContent();
            $this->assertStringContainsString('<div data-grout-viewer></div>', $html);
            $this->assertStringContainsString('grout-host-probe.js', $html);

            $this->get("/operator/content/grout-conformance-{$case}")->assertOk();
        }
    }

    #[Test]
    public function every_route_touching_a_conformance_instance_is_not_found_unless_strictly_enabled(): void
    {
        foreach ([false, 'true', 1, null] as $flag) {
            config(['grout.conformance.enabled' => $flag]);
            $label = json_encode($flag);

            $this->get('/content/grout-conformance-channel')->assertNotFound();
            $this->get('/operator/content/grout-conformance-channel')->assertNotFound();
            $this->getJson('/grout/state/grout-conformance-channel/grout-host-probe')->assertUnauthorized();
            $this->raw('PUT', '/grout/state/grout-conformance-channel/grout-host-probe', '{"value":{"marker":"x"}}')
                ->assertUnauthorized();
            $this->raw('POST', '/grout/events', '{"contentInstanceId":"grout-conformance-channel","widgetId":"grout-host-probe","event":{"verb":"probe.checked"}}')
                ->assertUnauthorized();
            $this->raw('POST', '/grout/incidents', '{"contentInstanceId":"grout-conformance-channel","widgetId":"grout-host-probe","reason":"corrupt"}')
                ->assertUnauthorized();

            $this->assertSame(0, DB::table('webnubs_learner_states')->count(), "flag {$label} wrote state");
            $this->assertSame(0, DB::table('webnubs_learning_events')->count(), "flag {$label} wrote an event");
            $this->assertSame(0, DB::table('webnubs_state_incidents')->count(), "flag {$label} wrote an incident");
        }
    }

    #[Test]
    public function a_valid_bearer_token_for_hidden_conformance_content_is_not_found_too(): void
    {
        // The delivery routes ask this host's ContentResolver, whose model scope hides the instance.
        config(['grout.conformance.enabled' => false]);
        $this->useGroutBearer('grout-conformance-channel');

        $this->getJson('/grout/state/grout-conformance-channel/grout-host-probe')->assertNotFound();
        $this->raw('PUT', '/grout/state/grout-conformance-channel/grout-host-probe', '{"value":{"marker":"x"}}')->assertNotFound();
        $this->raw('POST', '/grout/events', '{"contentInstanceId":"grout-conformance-channel","widgetId":"grout-host-probe","event":{"verb":"probe.checked"}}')->assertNotFound();
        $this->assertSame(0, DB::table('webnubs_learner_states')->count());
        $this->assertSame(0, DB::table('webnubs_learning_events')->count());
    }

    #[Test]
    public function the_index_never_lists_a_conformance_instance(): void
    {
        foreach ([true, false] as $flag) {
            config(['grout.conformance.enabled' => $flag]);

            $html = $this->get('/')->assertOk()->getContent();
            $this->assertStringContainsString('/content/photosynthesis-demo', $html);
            $this->assertStringNotContainsString('grout-conformance', $html);
            $this->assertStringNotContainsString('Conformance probe', $html);
        }
    }

    #[Test]
    public function real_content_behaves_the_same_under_either_flag(): void
    {
        $this->useGroutBearer('estimation-demo');
        foreach ([true, false] as $flag) {
            config(['grout.conformance.enabled' => $flag]);

            $this->get('/content/photosynthesis-demo')->assertOk();
            $this->get('/operator/content/photosynthesis-demo')->assertOk();
            $this->getJson('/grout/state/estimation-demo/estimation-earth-circumference')->assertOk();
        }
    }

    #[Test]
    public function the_seeder_makes_four_probe_instances_and_the_keying_pair_shares_one_widget_id(): void
    {
        $this->seed(ConformanceContentSeeder::class); // a second run

        $rows = ContentInstance::where('conformance', true)->orderBy('public_id')->get();
        $this->assertSame(
            ['grout-conformance-channel', 'grout-conformance-state-budget', 'grout-conformance-state-keying-a', 'grout-conformance-state-keying-b'],
            $rows->pluck('public_id')->all(),
        );

        foreach ($rows as $row) {
            $this->assertTrue($row->conformance);
            $this->assertCount(1, $row->widgets);
            $entry = $row->widgets[0];
            $this->assertSame(self::PROBE, $entry['module']);
            $this->assertSame(1, $entry['configVersion']);
            $this->assertEquals((object) ['case' => substr($row->public_id, strlen('grout-conformance-'))], $entry['config']);
        }

        $ids = $rows->mapWithKeys(fn (ContentInstance $r) => [$r->public_id => $r->widgets[0]['widgetId']]);
        $this->assertSame($ids['grout-conformance-state-keying-a'], $ids['grout-conformance-state-keying-b']);

        // Real content was not touched.
        $this->assertSame(4, ContentInstance::where('conformance', false)->count());
    }

    #[Test]
    public function the_seeder_resets_learner_rows_on_conformance_instances_only(): void
    {
        $probe = ContentInstance::where('public_id', 'grout-conformance-state-budget')->sole();
        $real = ContentInstance::where('public_id', 'estimation-demo')->sole();

        foreach ([$probe, $real] as $content) {
            DB::table('webnubs_learner_states')->insert(['learner_key' => str_repeat('a', 32), 'content_id' => $content->public_id, 'widget_id' => 'w', 'value' => '{}']);
            DB::table('webnubs_learning_events')->insert(['learner_key' => str_repeat('a', 32), 'content_id' => $content->public_id, 'widget_id' => 'w', 'verb' => 'v', 'event' => '{}']);
            DB::table('webnubs_state_incidents')->insert(['learner_key' => str_repeat('a', 32), 'content_id' => $content->public_id, 'widget_id' => 'w', 'kind' => 'write_refused', 'code' => 'budget']);
        }

        $this->seed(ConformanceContentSeeder::class);

        foreach (['webnubs_learner_states', 'webnubs_learning_events', 'webnubs_state_incidents'] as $table) {
            $this->assertSame([$real->public_id], DB::table($table)->pluck('content_id')->all(), $table);
        }
    }

    #[Test]
    public function the_seeder_refuses_when_conformance_is_not_enabled(): void
    {
        config(['grout.conformance.enabled' => 'true']);

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('grout.conformance.enabled');

        (new ConformanceContentSeeder)->run();
    }

    #[Test]
    public function the_probe_is_the_suites_fixture_byte_for_byte_and_the_manifest_pins_its_digest(): void
    {
        $probe = base_path('conformance/grout-host-probe.js');
        $fixture = dirname(base_path(), 2).'/packages/conformance/fixtures/host-probe/grout-host-probe.js';

        $this->assertFileExists($fixture);
        $this->assertSame(hash_file('sha256', $fixture), hash_file('sha256', $probe), 'the probe must be installed unmodified');

        $manifest = json_decode(file_get_contents(base_path('conformance/manifest.json')), true, flags: JSON_THROW_ON_ERROR);
        $this->assertCount(1, $manifest['modules']);
        $this->assertSame('grout-host-probe.js', $manifest['modules'][0]['module']['path']);
        $this->assertSame(self::PROBE, 'widgets/'.$manifest['modules'][0]['module']['path']);
        $this->assertSame('sha256-'.hash_file('sha256', $probe), $manifest['modules'][0]['module']['integrity']);
    }

    private function raw(string $method, string $uri, string $body): TestResponse
    {
        return $this->call($method, $uri, [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
        ], $body);
    }
}
