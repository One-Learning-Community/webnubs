<?php

namespace Tests\Delivery\Http;

use PHPUnit\Framework\Attributes\Test;
use RuntimeException;
use WebNubs\Laravel\Delivery\Models\LearnerState;
use WebNubs\Laravel\Delivery\Models\StateIncident;
use WebNubs\Laravel\Delivery\State\AttemptRecord;

/**
 * The HTTP contract around the whole-attempt store: GET and PUT /webnubs/state/{content}/{widget}.
 * The budget arithmetic is EloquentStateStoreTest's; this file proves the wire.
 */
class StateApiTest extends DeliveryTestCase
{
    #[Test]
    public function a_write_is_read_back_and_an_empty_read_is_not_found(): void
    {
        $this->useBearer('estimation-demo');
        $this->assertEquals((object) ['ok' => true, 'found' => false], $this->decoded($this->raw('GET', self::URL)->assertOk()));

        $value = '{"stateVersion":1,"payload":{"response":"40000","judgement":"correct"}}';
        $this->assertEquals((object) ['ok' => true], $this->decoded($this->raw('PUT', self::URL, '{"value":'.$value.'}')->assertOk()));

        $read = $this->decoded($this->raw('GET', self::URL)->assertOk());
        $this->assertTrue($read->ok);
        $this->assertTrue($read->found);
        $this->assertSame($value, AttemptRecord::encodeValue($read->value));
    }

    #[Test]
    public function values_keep_their_shape_over_the_wire(): void
    {
        $this->useBearer('estimation-demo');

        foreach (['{}', '[]', '{"0":"z"}', 'null', '0.1', "\"é中😀 a/b \u{2028}\""] as $json) {
            $this->raw('PUT', self::URL, '{"value":'.$json.'}')->assertOk()->assertExactJson(['ok' => true]);

            $read = $this->decoded($this->raw('GET', self::URL));
            $this->assertTrue($read->found, $json);
            $this->assertTrue(property_exists($read, 'value'), $json);
            $this->assertSame($json, AttemptRecord::encodeValue($read->value), $json);
        }
    }

    #[Test]
    public function a_write_over_the_whole_attempt_capacity_is_refused_with_budget(): void
    {
        config(['webnubs.delivery.capacity_bytes' => 4096]);
        $this->useBearer('estimation-demo');
        $this->raw('PUT', '/webnubs/state/estimation-demo/'.self::MCQ, '{"value":'.json_encode(str_repeat('a', 3000)).'}')->assertExactJson(['ok' => true]);
        $this->raw('PUT', self::URL, '{"value":"small"}')->assertExactJson(['ok' => true]);

        $this->raw('PUT', self::URL, '{"value":'.json_encode(str_repeat('b', 1500)).'}')
            ->assertOk()
            ->assertExactJson(['ok' => false, 'code' => 'budget']);

        $this->assertSame('small', $this->decoded($this->raw('GET', self::URL))->value);
        $this->assertSame(1, StateIncident::where('code', 'budget')->count());
    }

    #[Test]
    public function an_unknown_content_or_widget_is_not_found_and_writes_nothing(): void
    {
        // A token names one content id, and its scope is checked before the content is looked up:
        // another content, real or not, is forbidden rather than found or not found.
        $this->useBearer('estimation-demo');
        foreach (['/webnubs/state/no-such-content/'.self::NUB, '/webnubs/state/photosynthesis-demo/'.self::NUB] as $url) {
            $this->raw('GET', $url)->assertForbidden();
            $this->raw('PUT', $url, '{"value":1}')->assertForbidden();
        }
        $this->raw('GET', '/webnubs/state/estimation-demo/no-such-widget')->assertNotFound();
        $this->raw('PUT', '/webnubs/state/estimation-demo/no-such-widget', '{"value":1}')->assertNotFound();

        // A token for content the resolver does not know (unpublished, deleted) finds nothing.
        $this->useBearer('gone');
        $this->raw('GET', '/webnubs/state/gone/'.self::NUB)->assertNotFound();

        $this->assertSame(0, LearnerState::count());
        $this->assertSame(0, StateIncident::count());
    }

    #[Test]
    public function two_learners_never_see_each_others_rows(): void
    {
        $a = str_repeat('a', 32);
        $b = str_repeat('b', 32);
        $asA = $this->bearerHeader('estimation-demo', $a);
        $asB = $this->bearerHeader('estimation-demo', $b);

        $this->raw('PUT', self::URL, '{"value":"a-answer"}', $asA)->assertExactJson(['ok' => true]);
        $this->assertFalse($this->decoded($this->raw('GET', self::URL, '', $asB))->found);
        $this->raw('PUT', self::URL, '{"value":"b-answer"}', $asB)->assertExactJson(['ok' => true]);

        $this->assertSame('a-answer', $this->decoded($this->raw('GET', self::URL, '', $asA))->value);
        $this->assertSame('b-answer', $this->decoded($this->raw('GET', self::URL, '', $asB))->value);

        $this->assertSame(2, LearnerState::count());
        $this->assertEqualsCanonicalizing([$a, $b], LearnerState::pluck('learner_key')->all());
    }

    #[Test]
    public function learner_and_scope_fields_in_the_request_are_ignored(): void
    {
        $this->raw('PUT', self::URL, '{"value":"victim-answer"}', $this->bearerHeader('estimation-demo', str_repeat('b', 32)))->assertExactJson(['ok' => true]);

        $this->useBearer('estimation-demo', str_repeat('a', 32));

        $this->raw('PUT', self::URL.'?learner_key='.str_repeat('b', 32), json_encode([
            'value' => 'attacker',
            'learner_key' => str_repeat('b', 32),
            'learnerKey' => str_repeat('b', 32),
            'contentInstanceId' => 'photosynthesis-demo',
            'widgetId' => self::MCQ,
        ]))->assertExactJson(['ok' => true]);
        $this->assertSame('attacker', $this->decoded($this->raw('GET', self::URL.'?learner_key='.str_repeat('b', 32)))->value);
        $this->assertSame('"victim-answer"', LearnerState::where('learner_key', str_repeat('b', 32))->sole()->value);
        $this->assertSame('"attacker"', LearnerState::where('learner_key', str_repeat('a', 32))->sole()->value);
        $this->assertSame(self::NUB, LearnerState::where('learner_key', str_repeat('a', 32))->sole()->widget_id);
        $this->assertSame(2, LearnerState::count());
    }

    #[Test]
    public function the_learner_key_never_appears_in_a_response(): void
    {
        $key = $this->useBearer('estimation-demo', str_repeat('c', 32));

        $put = $this->raw('PUT', self::URL, '{"value":1}')->assertOk();
        $get = $this->raw('GET', self::URL)->assertOk();

        $this->assertStringNotContainsString($key, $put->getContent());
        $this->assertStringNotContainsString($key, $get->getContent());
        $this->assertSame($key, LearnerState::sole()->learner_key);
    }

    #[Test]
    public function a_body_that_is_not_a_value_envelope_is_refused_with_payload(): void
    {
        $this->useBearer('estimation-demo');
        $deep = str_repeat('[', AttemptRecord::MAX_DEPTH + 1).str_repeat(']', AttemptRecord::MAX_DEPTH + 1);

        foreach (['{nope', '[1]', '"x"', '{}', '{"other":1}', '{"value":'.$deep.'}'] as $raw) {
            $this->raw('PUT', self::URL, $raw)->assertOk()->assertExactJson(['ok' => false, 'code' => 'payload']);
        }

        $this->assertSame(0, LearnerState::count());
        $this->assertSame(6, StateIncident::where('kind', 'write_refused')->where('code', 'payload')->count());

        $fits = str_repeat('[', AttemptRecord::MAX_DEPTH).str_repeat(']', AttemptRecord::MAX_DEPTH);
        $this->raw('PUT', self::URL, '{"value":'.$fits.'}')->assertExactJson(['ok' => true]);
    }

    #[Test]
    public function a_body_over_the_ceiling_is_refused_before_it_is_decoded(): void
    {
        config(['webnubs.delivery.capacity_bytes' => 4096]);
        $this->useBearer('estimation-demo');
        $raw = '{"value":"'.str_repeat('x', 4 * 4096).'"}';

        $this->raw('PUT', self::URL, $raw)->assertOk()->assertExactJson(['ok' => false, 'code' => 'budget']);

        $this->assertSame(0, LearnerState::count());
        $incident = StateIncident::sole();
        $this->assertSame('budget', $incident->code);
        $this->assertSame(['requestBytes' => strlen($raw), 'ceilingBytes' => 4 * 4096, 'decoded' => false], $incident->detail);
    }

    #[Test]
    public function a_store_failure_is_never_reported_as_saved(): void
    {
        $this->useBearer('estimation-demo');
        $this->raw('PUT', self::URL, '{"value":"before"}')->assertExactJson(['ok' => true]);
        LearnerState::saving(fn () => throw new RuntimeException('disk full'));

        try {
            $response = $this->raw('PUT', self::URL, '{"value":"after"}');
        } finally {
            LearnerState::flushEventListeners();
        }

        $this->assertGreaterThanOrEqual(500, $response->getStatusCode());
        $this->assertSame('"before"', LearnerState::sole()->value);
        $incident = StateIncident::sole();
        $this->assertSame('write_refused', $incident->kind);
        $this->assertSame('transport', $incident->code);
        $this->assertSame(['error' => 'RuntimeException'], $incident->detail);
    }

    #[Test]
    public function a_widget_id_with_a_slash_is_addressable(): void
    {
        $this->useBearer('estimation-demo');

        $this->raw('PUT', '/webnubs/state/estimation-demo/unit%2F%C3%A9', '{"value":"ok"}')->assertExactJson(['ok' => true]);

        $this->assertSame('ok', $this->decoded($this->raw('GET', '/webnubs/state/estimation-demo/unit%2F%C3%A9'))->value);
        $this->assertSame('unit/é', LearnerState::sole()->widget_id);
    }
}
