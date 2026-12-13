<?php

namespace Tests\Feature\Grout;

use Database\Seeders\DemoContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\Test;
use Tests\Feature\Grout\Concerns\SendsGroutBearer;
use Tests\TestCase;
use WebNubs\Laravel\Delivery\Models\LearnerState;
use WebNubs\Laravel\Delivery\State\AttemptRecord;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * GET /operator/content/{content}: the single-learner debug view (D-06).
 *
 * State is seeded through the real endpoints, so the byte totals come from the write path
 * rather than from a raw insert.
 */
class OperatorPageTest extends TestCase
{
    use RefreshDatabase;
    use SendsGroutBearer;

    private const NUB = 'estimation-earth-circumference';

    private const MCQ = 'estimation-seconds-per-day';

    private const PAGE = '/operator/content/estimation-demo';

    private const MCQ_INTEGRITY = 'sha256-ebfec892542704dd1f8683d2334f518ff2d491dec7f5d614e2bc643e19b7d6b9';

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(DemoContentSeeder::class);
        $this->useGroutBearer('estimation-demo');
    }

    #[Test]
    public function the_page_shows_this_learners_attempt(): void
    {
        $this->seedLearnerA();
        $key = session('grout.learner_key');

        $response = $this->get(self::PAGE)->assertOk();

        $this->assertStringContainsString("script-src 'self'", $response->headers->get('Content-Security-Policy'));
        $response->assertSee(self::NUB)->assertSee(self::MCQ);

        $rows = LearnerState::where('learner_key', $key)->get();
        foreach ($rows as $row) {
            $response->assertSee('data-value-bytes="'.strlen($row->value).'"', escape: false);
        }
        $total = AttemptRecord::recordBytes($rows->pluck('value', 'widget_id')->all());
        $response->assertSeeText("Whole attempt: {$total} of 65536 bytes (grout-host-database)");

        $response->assertSee('attempt.started')->assertSee('item.responded')->assertSee('result.scored');
        $response->assertSee('write_refused')->assertSee('budget');
        $response->assertSee('discarded')->assertSee('unknown-version');
        $response->assertSeeText('single-learner debug view');
    }

    #[Test]
    public function the_page_shows_the_last_fifty_events_and_only_this_learner(): void
    {
        $this->putRaw('/grout/state/estimation-demo/'.self::NUB, '{"value":"b-private-answer"}');
        $this->postEvent(self::NUB, 'b.private.verb');
        $b = session('grout.learner_key');

        $this->flushSession();
        $this->useGroutBearer('estimation-demo');
        $this->putRaw('/grout/state/estimation-demo/'.self::NUB, '{"value":"a-answer"}');
        for ($i = 0; $i < 55; $i++) {
            $this->postEvent(self::NUB, 'item.responded');
        }
        $a = session('grout.learner_key');

        $response = $this->get(self::PAGE)->assertOk();

        $this->assertSame(50, substr_count($response->getContent(), 'data-event-row'));
        $response->assertSee('a-answer');
        $response->assertDontSee('b-private-answer')->assertDontSee('b.private.verb');
        $response->assertDontSee($a, escape: false)->assertDontSee($b, escape: false);
    }

    #[Test]
    public function stored_values_are_escaped(): void
    {
        $this->putRaw('/grout/state/estimation-demo/'.self::NUB, '{"value":"<img src=x onerror=alert(1)>"}')
            ->assertExactJson(['ok' => true]);
        $this->postEvent(self::NUB, '<b>verb</b>');

        $this->get(self::PAGE)
            ->assertOk()
            ->assertDontSee('<img src=x onerror=alert(1)>', escape: false)
            ->assertDontSee('<b>verb</b>', escape: false)
            ->assertSee('&lt;img src=x onerror=alert(1)&gt;', escape: false);
    }

    #[Test]
    public function the_content_page_links_it_and_an_unknown_content_is_not_found(): void
    {
        $this->installModules();

        $this->get('/content/estimation-demo')
            ->assertOk()
            ->assertSee(route('operator.content', 'estimation-demo'), escape: false)
            ->assertSeeText("Operator view for this session's learner", escape: false);

        $this->get('/operator/content/no-such-content')->assertNotFound();
    }

    private function seedLearnerA(): void
    {
        $this->putRaw('/grout/state/estimation-demo/'.self::NUB, '{"value":{"stateVersion":1,"payload":{"response":"40000","judgement":"correct"}}}')
            ->assertExactJson(['ok' => true]);
        $this->putRaw('/grout/state/estimation-demo/'.self::MCQ, '{"value":{"selected":["s86k"],"attempts":1}}')
            ->assertExactJson(['ok' => true]);

        foreach (['attempt.started', 'item.responded', 'result.scored'] as $verb) {
            $this->postEvent(self::NUB, $verb);
        }

        $this->putRaw('/grout/state/estimation-demo/'.self::NUB, '{"value":"'.str_repeat('x', 70000).'"}')
            ->assertExactJson(['ok' => false, 'code' => 'budget']);

        $this->call('POST', '/grout/incidents', [], [], [], $this->jsonServer(), json_encode([
            'contentInstanceId' => 'estimation-demo',
            'widgetId' => self::MCQ,
            'reason' => 'unknown-version',
        ]))->assertNoContent();
    }

    private function postEvent(string $widgetId, string $verb): void
    {
        $this->call('POST', '/grout/events', [], [], [], $this->jsonServer(), json_encode([
            'contentInstanceId' => 'estimation-demo',
            'widgetId' => $widgetId,
            'event' => ['verb' => $verb, 'payload' => new \stdClass],
        ]))->assertNoContent();
    }

    private function putRaw(string $uri, string $raw): TestResponse
    {
        return $this->call('PUT', $uri, [], [], [], $this->jsonServer(), $raw);
    }

    /** @return array<string, string> */
    private function jsonServer(): array
    {
        return ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'];
    }

    private function installModules(): void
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
        InstalledModule::create([
            'path' => 'widgets/webnubs-estimate.js',
            'name' => 'test-'.basename('widgets/webnubs-estimate.js', '.js'),
            'disk' => 'public',
            'externals' => [],
            'served_path' => Installer::servedPath('widgets/webnubs-estimate.js', hash_file('sha256', base_path('nubs/webnubs-estimate/webnubs-estimate.js'))),
            'integrity' => (string) Integrity::ofFile(base_path('nubs/webnubs-estimate/webnubs-estimate.js')),
            'title' => 'webnubs-estimate.js',
        ]);
    }
}
