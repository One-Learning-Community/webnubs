<?php

namespace Tests\Delivery\Http;

use PHPUnit\Framework\Attributes\Test;
use WebNubs\Laravel\Delivery\Models\StateIncident;
use WebNubs\Laravel\Delivery\State\AttemptRecord;

/**
 * GET and PUT /webnubs/host-record/{content}: the viewer's own record of what it observed, kept so a
 * container's score and gates survive a reload. One per learner and content, counted in the same
 * whole-attempt capacity as the widgets' state and refused by the same rules.
 */
class HostRecordApiTest extends DeliveryTestCase
{
    private const RECORD_URL = '/webnubs/host-record/estimation-demo';

    private const RECORD = '{"observed":{"q1":{"aspects":{"attempted":true,"complete":false,"responded":false},"unscored":false}},"recordVersion":1}';

    #[Test]
    public function a_record_is_read_back_and_an_empty_read_is_not_found(): void
    {
        $this->useBearer('estimation-demo');
        $this->assertEquals((object) ['ok' => true, 'found' => false], $this->decoded($this->raw('GET', self::RECORD_URL)->assertOk()));

        $this->raw('PUT', self::RECORD_URL, '{"value":'.self::RECORD.'}')->assertOk()->assertExactJson(['ok' => true]);

        $read = $this->decoded($this->raw('GET', self::RECORD_URL)->assertOk());
        $this->assertTrue($read->found);
        $this->assertSame(self::RECORD, AttemptRecord::encodeValue($read->value));
    }

    #[Test]
    public function the_record_belongs_to_one_learner(): void
    {
        $this->useBearer('estimation-demo');
        $this->raw('PUT', self::RECORD_URL, '{"value":'.self::RECORD.'}')->assertExactJson(['ok' => true]);

        $this->useBearer('estimation-demo');
        $this->assertFalse($this->decoded($this->raw('GET', self::RECORD_URL))->found);
    }

    #[Test]
    public function another_contents_record_is_forbidden(): void
    {
        $this->useBearer('estimation-demo');
        $this->raw('GET', '/webnubs/host-record/photosynthesis-demo')->assertForbidden();
        $this->raw('PUT', '/webnubs/host-record/photosynthesis-demo', '{"value":{}}')->assertForbidden();
    }

    #[Test]
    public function a_widget_write_that_fits_alone_but_not_beside_the_record_is_refused(): void
    {
        config(['webnubs.delivery.capacity_bytes' => 4096]);
        $this->useBearer('estimation-demo');
        $this->raw('PUT', self::RECORD_URL, '{"value":'.json_encode(str_repeat('r', 3000)).'}')->assertExactJson(['ok' => true]);

        $this->raw('PUT', self::URL, '{"value":'.json_encode(str_repeat('w', 1500)).'}')
            ->assertExactJson(['ok' => false, 'code' => 'budget']);
        $this->raw('PUT', self::URL, '{"value":"small"}')->assertExactJson(['ok' => true]);
    }

    #[Test]
    public function a_record_that_does_not_fit_is_refused_whole(): void
    {
        config(['webnubs.delivery.capacity_bytes' => 4096]);
        $this->useBearer('estimation-demo');
        $this->raw('PUT', self::URL, '{"value":'.json_encode(str_repeat('w', 3000)).'}')->assertExactJson(['ok' => true]);
        $this->raw('PUT', self::RECORD_URL, '{"value":"small"}')->assertExactJson(['ok' => true]);

        $this->raw('PUT', self::RECORD_URL, '{"value":'.json_encode(str_repeat('r', 1500)).'}')
            ->assertExactJson(['ok' => false, 'code' => 'budget']);

        $this->assertSame('small', $this->decoded($this->raw('GET', self::RECORD_URL))->value);
        $this->assertSame(1, StateIncident::where('code', 'budget')->where('widget_id', '')->count());
    }

    #[Test]
    public function the_attempt_is_measured_with_the_record_as_one_more_entry_keyed_host(): void
    {
        $widgets = ['q1' => '"a"', 'q2' => '{"b":1}'];
        $host = '{"x":1}';

        $this->assertSame(
            AttemptRecord::framingBytes(['q1', 'q2', 'host']) + strlen('"a"') + strlen('{"b":1}') + strlen($host),
            AttemptRecord::attemptBytes($widgets, $host),
        );
        $this->assertSame(AttemptRecord::recordBytes($widgets), AttemptRecord::attemptBytes($widgets, null));
        $this->assertSame(AttemptRecord::framingBytes(['host']) + strlen($host), AttemptRecord::attemptBytes([], $host));
    }

    #[Test]
    public function a_widget_named_host_does_not_change_the_measure(): void
    {
        $widgets = ['host' => '"a"'];
        $this->assertSame(
            AttemptRecord::framingBytes(['host', 'host']) + strlen('"a"') + strlen('{}'),
            AttemptRecord::attemptBytes($widgets, '{}'),
        );
    }

    #[Test]
    public function a_body_without_a_value_is_refused_as_payload(): void
    {
        $this->useBearer('estimation-demo');
        $this->raw('PUT', self::RECORD_URL, '{"nope":1}')->assertExactJson(['ok' => false, 'code' => 'payload']);
    }
}
