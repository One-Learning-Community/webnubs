<?php

namespace Tests\Feature\Grout;

use App\Models\LearningEvent;
use Database\Seeders\DemoContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\Test;
use Tests\Feature\Grout\Concerns\SendsGroutBearer;
use Tests\TestCase;

/**
 * POST /grout/events: every event the viewer hands the adapter becomes one row, attributed to
 * the widget whose context the viewer derived, stored as received, with nothing
 * learner-identifying added to it (TELEMETRY-021..025).
 */
class TelemetryApiTest extends TestCase
{
    use RefreshDatabase;
    use SendsGroutBearer;

    private const NUB = 'estimation-earth-circumference';

    private const EVENT = '{"verb":"item.responded","payload":{"response":"40000","correct":true},"extensions":{}}';

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(DemoContentSeeder::class);
        $this->useGroutBearer('estimation-demo');
    }

    #[Test]
    public function an_event_is_stored_as_received_and_attributed(): void
    {
        $this->postEvent('{"contentInstanceId":"estimation-demo","widgetId":"'.self::NUB.'","event":'.self::EVENT.'}')
            ->assertNoContent();

        $row = LearningEvent::sole();
        $this->assertSame('item.responded', $row->verb);
        $this->assertSame(self::NUB, $row->widget_id);
        $this->assertSame(session('grout.learner_key'), $row->learner_key);
        $this->assertMatchesRegularExpression('/^[0-9a-f]{32}$/', $row->learner_key);

        $stored = json_decode($row->event, false, flags: JSON_THROW_ON_ERROR);
        $this->assertEquals(json_decode(self::EVENT, false), $stored);
        $this->assertSame(['verb', 'payload', 'extensions'], array_keys(get_object_vars($stored)));
        $this->assertInstanceOf(\stdClass::class, $stored->extensions);
        $this->assertStringNotContainsString($row->learner_key, $row->event);
    }

    #[Test]
    public function identical_events_are_two_rows_and_an_unattributed_event_stores_null(): void
    {
        $body = '{"contentInstanceId":"estimation-demo","widgetId":"'.self::NUB.'","event":'.self::EVENT.'}';
        $this->postEvent($body)->assertNoContent();
        $this->postEvent($body)->assertNoContent();
        $this->postEvent('{"contentInstanceId":"estimation-demo","widgetId":null,"event":'.self::EVENT.'}')->assertNoContent();
        $this->postEvent('{"contentInstanceId":"estimation-demo","event":'.self::EVENT.'}')->assertNoContent();

        $this->assertSame(4, LearningEvent::count());
        $this->assertSame(2, LearningEvent::whereNull('widget_id')->count());
    }

    #[Test]
    public function an_unknown_content_or_widget_is_not_found_and_stores_nothing(): void
    {
        $this->postEvent('{"contentInstanceId":"no-such-content","widgetId":null,"event":'.self::EVENT.'}')->assertForbidden();
        $this->postEvent('{"contentInstanceId":"estimation-demo","widgetId":"no-such-widget","event":'.self::EVENT.'}')->assertNotFound();
        $this->postEvent('{"contentInstanceId":"photosynthesis-demo","widgetId":"'.self::NUB.'","event":'.self::EVENT.'}')->assertForbidden();

        $this->assertSame(0, LearningEvent::count());
    }

    #[Test]
    public function a_malformed_event_is_unprocessable_and_an_oversized_body_is_too_large(): void
    {
        foreach ([
            '{nope',
            '{"contentInstanceId":"estimation-demo","widgetId":null,"event":"x"}',
            '{"contentInstanceId":"estimation-demo","widgetId":null,"event":[]}',
            '{"contentInstanceId":"estimation-demo","widgetId":null}',
            '{"contentInstanceId":"estimation-demo","widgetId":null,"event":{"payload":{}}}',
            '{"contentInstanceId":"estimation-demo","widgetId":null,"event":{"verb":""}}',
            '{"contentInstanceId":"estimation-demo","widgetId":null,"event":{"verb":7}}',
            '{"contentInstanceId":"estimation-demo","widgetId":null,"event":{"verb":"'.str_repeat('v', 101).'"}}',
        ] as $raw) {
            $this->postEvent($raw)->assertUnprocessable();
        }

        $this->postEvent('{"contentInstanceId":"estimation-demo","widgetId":null,"event":{"verb":"'.str_repeat('v', 100).'"}}')
            ->assertNoContent();

        $this->postEvent('{"contentInstanceId":"estimation-demo","widgetId":null,"event":{"verb":"x","payload":"'.str_repeat('p', 16384).'"}}')
            ->assertStatus(413);

        $this->assertSame(1, LearningEvent::count());
    }

    #[Test]
    public function an_event_without_a_bearer_token_is_refused(): void
    {
        $this->withServerVariables(['HTTP_AUTHORIZATION' => '']);
        $this->withSession(['grout.learner_key' => str_repeat('a', 32)]);

        $body = '{"contentInstanceId":"estimation-demo","widgetId":null,"event":'.self::EVENT.'}';
        $this->postEvent($body)->assertUnauthorized();
        $this->postEvent($body, ['HTTP_SEC_FETCH_SITE' => 'cross-site'])->assertUnauthorized();
        $this->assertSame(0, LearningEvent::count());
    }

    private function postEvent(string $raw, array $server = []): TestResponse
    {
        return $this->call('POST', '/grout/events', [], [], [], array_merge([
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
        ], $server), $raw);
    }
}
