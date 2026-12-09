<?php

namespace Tests\Feature\Grout;

use App\Models\StateIncident;
use Database\Seeders\DemoContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\Test;
use Tests\Feature\Grout\Concerns\SendsGroutBearer;
use Tests\TestCase;

/**
 * POST /grout/incidents: a widget-reported discard reaches the operator (STATE-007), and so
 * does a learner-state write the browser's viewer refused (STATE-018).
 *
 * THIS INVARIANT WAS DELIBERATELY NARROWED ON 2026-09-28 (quick 260928-e7v, F-57). It used to be
 * "a client can file only a `discarded` incident, never a `write_refused` one". That left
 * STATE-018 failing: the viewer's allocator refuses an over-budget write in the browser, before
 * the adapter, so the server never sees it and the operator page recorded nothing. The client
 * may now file exactly ONE more shape, and nothing else:
 *
 *   {contentInstanceId, widgetId, kind: "write_refused", code: "budget", detail: {the six
 *    numeric fields of the viewer's allocator report}}
 *
 * recorded with `source` = `client-reported`, so the operator page says a browser reported it
 * rather than the server observing it. What stays forbidden: choosing the learner, any other
 * kind, any other code, any other member, a non-numeric or out-of-range detail, and a widget
 * outside the envelope. A body with no `kind` is a discard exactly as before. The server's own
 * budget refusal (StateStore::write) is unchanged and records no source.
 */
class DiscardApiTest extends TestCase
{
    use RefreshDatabase;
    use SendsGroutBearer;

    private const NUB = 'estimation-earth-circumference';

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(DemoContentSeeder::class);
        $this->useGroutBearer('estimation-demo');
    }

    #[Test]
    public function a_discard_is_recorded_for_the_session_learner(): void
    {
        $this->postDiscard('{"contentInstanceId":"estimation-demo","widgetId":"'.self::NUB.'","reason":"unknown-version"}')
            ->assertNoContent();

        $row = StateIncident::sole();
        $this->assertSame('discarded', $row->kind);
        $this->assertSame('unknown-version', $row->reason);
        $this->assertSame(self::NUB, $row->widget_id);
        $this->assertNull($row->code);
        $this->assertNull($row->detail);
        $this->assertSame(session('grout.learner_key'), $row->learner_key);
    }

    #[Test]
    public function a_discard_cannot_choose_its_code_detail_or_learner(): void
    {
        $this->postDiscard(json_encode([
            'contentInstanceId' => 'estimation-demo',
            'widgetId' => self::NUB,
            'reason' => 'corrupt',
            'code' => 'budget',
            'learner_key' => str_repeat('b', 32),
            'detail' => ['attemptBytes' => 1],
        ]))->assertNoContent();

        $row = StateIncident::sole();
        $this->assertSame('discarded', $row->kind);
        $this->assertNull($row->code);
        $this->assertNull($row->detail);
        $this->assertNull($row->source);
        $this->assertSame(session('grout.learner_key'), $row->learner_key);
        $this->assertNotSame(str_repeat('b', 32), $row->learner_key);
    }

    #[Test]
    public function a_browser_refused_budget_write_is_recorded_as_client_reported(): void
    {
        $this->postDiscard(json_encode(self::refusal()))->assertNoContent();

        $row = StateIncident::sole();
        $this->assertSame(StateIncident::WRITE_REFUSED, $row->kind);
        $this->assertSame('budget', $row->code);
        $this->assertSame(StateIncident::CLIENT_REPORTED, $row->source);
        $this->assertNull($row->reason);
        $this->assertSame(self::DETAIL, $row->detail);
        $this->assertSame(self::NUB, $row->widget_id);
        $this->assertSame(session('grout.learner_key'), $row->learner_key);
    }

    #[Test]
    public function every_other_refusal_shape_is_refused_and_writes_nothing(): void
    {
        $unprocessable = [
            'another kind' => self::refusal(['kind' => 'transport_failed']),
            'kind discarded named explicitly' => self::refusal(['kind' => 'discarded']),
            'kind not a string' => self::refusal(['kind' => 1]),
            'another code' => self::refusal(['code' => 'transport']),
            'no code' => self::refusal(['code' => null]),
            'a learner chosen' => self::refusal(['learner_key' => str_repeat('b', 32)]),
            'a reason as well' => self::refusal(['reason' => 'corrupt']),
            'a source chosen' => self::refusal(['source' => 'server']),
            'no detail' => self::refusal(['detail' => null]),
            'detail a list' => self::refusal(['detail' => [1, 2, 3, 4, 5, 6]]),
            'detail missing a field' => self::refusal(['detail' => array_diff_key(self::DETAIL, ['bytes' => true])]),
            'detail with another field' => self::refusal(['detail' => self::DETAIL + ['note' => 1]]),
            'detail with a string' => self::refusal(['detail' => ['bytes' => '69810'] + self::DETAIL]),
            'detail with a float' => self::refusal(['detail' => ['bytes' => 1.5] + self::DETAIL]),
            'detail negative' => self::refusal(['detail' => ['committedBytes' => -1] + self::DETAIL]),
            'detail out of range' => self::refusal(['detail' => ['attemptTotalBytes' => 2 ** 40] + self::DETAIL]),
            'no shortfall' => self::refusal(['detail' => ['shortfallBytes' => 0] + self::DETAIL]),
        ];
        foreach ($unprocessable as $case => $body) {
            $this->postDiscard(json_encode(array_filter($body, fn ($v) => $v !== null)))->assertUnprocessable();
            $this->assertSame(0, StateIncident::count(), $case);
        }

        $this->postDiscard(json_encode(self::refusal(['widgetId' => 'no-such-widget'])))->assertNotFound();
        $this->postDiscard(json_encode(self::refusal(['contentInstanceId' => 'photosynthesis-demo'])))->assertForbidden();
        $this->assertSame(0, StateIncident::count());
    }

    #[Test]
    public function the_operator_page_says_a_browser_reported_it(): void
    {
        $this->postDiscard(json_encode(self::refusal()))->assertNoContent();

        $html = $this->get('/operator/content/estimation-demo')->assertOk()->getContent();

        $this->assertMatchesRegularExpression(
            '#<td>write_refused</td>\s*<td>budget</td>\s*<td>client-reported: the viewer in the learner&\#039;s browser refused this write, and the server never received it</td>#',
            $html,
        );
    }

    /** The six numeric fields of the viewer's allocator report. */
    private const DETAIL = [
        'bytes' => 69810,
        'attemptTotalBytes' => 70103,
        'shortfallBytes' => 4567,
        'capacityBytes' => 65536,
        'committedBytes' => 256,
        'hostBookkeepingBytes' => 37,
    ];

    /** @return array<string, mixed> */
    private static function refusal(array $override = []): array
    {
        return array_merge([
            'contentInstanceId' => 'estimation-demo',
            'widgetId' => self::NUB,
            'kind' => 'write_refused',
            'code' => 'budget',
            'detail' => self::DETAIL,
        ], $override);
    }

    #[Test]
    public function a_bad_reason_is_unprocessable(): void
    {
        foreach ([
            '{"contentInstanceId":"estimation-demo","widgetId":"'.self::NUB.'"}',
            '{"contentInstanceId":"estimation-demo","widgetId":"'.self::NUB.'","reason":7}',
            '{"contentInstanceId":"estimation-demo","widgetId":"'.self::NUB.'","reason":null}',
            '{"contentInstanceId":"estimation-demo","widgetId":"'.self::NUB.'","reason":"'.str_repeat('r', 201).'"}',
            '{nope',
            '[]',
        ] as $raw) {
            $this->postDiscard($raw)->assertUnprocessable();
        }

        $this->postDiscard('{"contentInstanceId":"estimation-demo","widgetId":"'.self::NUB.'","reason":"'.str_repeat('r', 200).'"}')
            ->assertNoContent();
        $this->assertSame(1, StateIncident::count());
    }

    #[Test]
    public function an_unknown_content_or_widget_is_not_found_and_an_oversized_body_is_too_large(): void
    {
        $this->postDiscard('{"contentInstanceId":"no-such-content","widgetId":"'.self::NUB.'","reason":"x"}')->assertForbidden();
        $this->postDiscard('{"contentInstanceId":"estimation-demo","widgetId":"no-such-widget","reason":"x"}')->assertNotFound();
        $this->postDiscard('{"contentInstanceId":"photosynthesis-demo","widgetId":"'.self::NUB.'","reason":"x"}')->assertForbidden();
        $this->postDiscard('{"contentInstanceId":"estimation-demo","widgetId":"'.self::NUB.'","reason":"x","pad":"'.str_repeat('p', 4096).'"}')
            ->assertStatus(413);

        $this->assertSame(0, StateIncident::count());
    }

    #[Test]
    public function a_discard_without_a_bearer_token_is_refused(): void
    {
        $this->withServerVariables(['HTTP_AUTHORIZATION' => '']);
        $this->withSession(['grout.learner_key' => str_repeat('a', 32)]);

        $body = '{"contentInstanceId":"estimation-demo","widgetId":"'.self::NUB.'","reason":"x"}';
        $this->postDiscard($body)->assertUnauthorized();
        $this->postDiscard($body, ['HTTP_SEC_FETCH_SITE' => 'cross-site'])->assertUnauthorized();
        $this->assertSame(0, StateIncident::count());
    }

    private function postDiscard(string $raw, array $server = []): TestResponse
    {
        return $this->call('POST', '/grout/incidents', [], [], [], array_merge([
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
        ], $server), $raw);
    }
}
