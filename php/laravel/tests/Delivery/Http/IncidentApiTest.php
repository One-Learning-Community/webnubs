<?php

namespace Tests\Delivery\Http;

use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\Test;
use WebNubs\Laravel\Delivery\Models\StateIncident;

/**
 * POST /webnubs/incidents: a widget-reported discard reaches the operator (STATE-007), and so does
 * a learner-state write the browser's viewer refused (STATE-018).
 *
 * A client may file a `discarded` incident (no `kind` member) or exactly ONE other shape:
 * `{contentInstanceId, widgetId, kind: "write_refused", code: "budget", detail: {the six numeric
 * fields of the viewer's allocator report}}`, recorded as `client-reported`. What stays forbidden:
 * choosing the learner, any other kind, any other code, any other member, a non-numeric or
 * out-of-range detail, and a widget outside the envelope.
 */
class IncidentApiTest extends DeliveryTestCase
{
    /** The six numeric fields of the viewer's allocator report. */
    private const DETAIL = [
        'bytes' => 69810,
        'attemptTotalBytes' => 70103,
        'shortfallBytes' => 4567,
        'capacityBytes' => 65536,
        'committedBytes' => 256,
        'hostBookkeepingBytes' => 37,
    ];

    private string $learner;

    protected function setUp(): void
    {
        parent::setUp();

        $this->learner = $this->useBearer('estimation-demo');
    }

    #[Test]
    public function a_discard_is_recorded_for_the_tokens_learner(): void
    {
        $this->postDiscard('{"contentInstanceId":"estimation-demo","widgetId":"'.self::NUB.'","reason":"unknown-version"}')
            ->assertNoContent();

        $row = StateIncident::sole();
        $this->assertSame('discarded', $row->kind);
        $this->assertSame('unknown-version', $row->reason);
        $this->assertSame(self::NUB, $row->widget_id);
        $this->assertSame('estimation-demo', $row->content_id);
        $this->assertNull($row->code);
        $this->assertNull($row->detail);
        $this->assertSame($this->learner, $row->learner_key);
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
        $this->assertSame($this->learner, $row->learner_key);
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
        $this->assertSame($this->learner, $row->learner_key);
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
    public function a_bad_reason_is_unprocessable(): void
    {
        foreach ([
            '{"contentInstanceId":"estimation-demo","widgetId":"'.self::NUB.'"}',
            '{"contentInstanceId":"estimation-demo","widgetId":"'.self::NUB.'","reason":7}',
            '{"contentInstanceId":"estimation-demo","widgetId":"'.self::NUB.'","reason":null}',
            '{"contentInstanceId":"estimation-demo","widgetId":"'.self::NUB.'","reason":"'.str_repeat('r', 201).'"}',
            '{"contentInstanceId":"estimation-demo","reason":"x"}',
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

    private function postDiscard(string $raw, array $server = []): TestResponse
    {
        return $this->raw('POST', '/webnubs/incidents', $raw, $server);
    }
}
