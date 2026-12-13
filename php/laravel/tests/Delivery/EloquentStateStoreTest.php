<?php

namespace Tests\Delivery;

use Illuminate\Support\Facades\DB;
use InvalidArgumentException;
use PHPUnit\Framework\Attributes\Test;
use RuntimeException;
use Tests\PackageTestCase;
use WebNubs\Laravel\Delivery\Models\LearnerState;
use WebNubs\Laravel\Delivery\Models\StateIncident;
use WebNubs\Laravel\Delivery\State\AttemptRecord;
use WebNubs\Laravel\Delivery\State\EloquentStateStore;
use WebNubs\Laravel\Delivery\State\StateScope;
use WebNubs\Laravel\Delivery\State\StateStore;

/**
 * The whole-attempt store (STATE-008..018), below HTTP. The capacity is read at construction, so
 * the store is resolved from the container AFTER any config change.
 */
class EloquentStateStoreTest extends PackageTestCase
{
    private const LEARNER = 'learner-a';

    private const CONTENT = 'estimation-demo';

    private const NUB = 'estimation-earth-circumference';

    private const MCQ = 'estimation-seconds-per-day';

    #[Test]
    public function the_default_store_is_eloquent_and_reads_its_limits_from_config(): void
    {
        $store = $this->store();

        $this->assertInstanceOf(EloquentStateStore::class, $store);
        $this->assertSame(65536, $store->capacityBytes());
        $this->assertSame('webnubs-laravel-database', $store->capacityProvenance());
        $this->assertSame(4 * 65536, $store->maxRequestBytes());
    }

    #[Test]
    public function a_write_is_read_back_and_nothing_stored_reads_null(): void
    {
        $store = $this->store();
        $scope = $this->scope(self::LEARNER, self::NUB);
        $value = $this->canonical('{"stateVersion":1,"payload":{"response":"40000","judgement":"correct"}}');

        $this->assertNull($store->read($scope));
        $this->assertTrue($store->write($scope, $value)->accepted);
        $this->assertSame($value, $store->read($scope));
    }

    #[Test]
    public function values_keep_their_shape_and_bytes(): void
    {
        $store = $this->store();
        $scope = $this->scope(self::LEARNER, self::NUB);

        foreach (['{}', '[]', '{"0":"z"}', 'null', '0.1', "\"é中😀 a/b \u{2028}\""] as $json) {
            $value = $this->canonical($json);
            $this->assertTrue($store->write($scope, $value)->accepted, $json);
            $this->assertSame($json, $store->read($scope), $json);
            $this->assertEquals(json_decode($json, false), AttemptRecord::decodeValue($store->read($scope)));
        }
    }

    #[Test]
    public function a_write_that_fits_alone_but_not_in_the_whole_attempt_is_refused_whole(): void
    {
        config(['webnubs.delivery.capacity_bytes' => 4096]);
        $store = $this->store();
        $a = $this->canonical(json_encode(str_repeat('a', 3000)));
        $b = $this->canonical(json_encode(str_repeat('b', 1500)));

        $this->assertTrue($store->write($this->scope(self::LEARNER, self::MCQ), $a)->accepted);
        $outcome = $store->write($this->scope(self::LEARNER, self::NUB), $b);

        $this->assertFalse($outcome->accepted);
        $this->assertSame('budget', $outcome->code);
        $this->assertNull($store->read($this->scope(self::LEARNER, self::NUB)));
        $this->assertSame($a, $store->read($this->scope(self::LEARNER, self::MCQ)));

        $incident = StateIncident::sole();
        $this->assertSame('write_refused', $incident->kind);
        $this->assertSame('budget', $incident->code);
        $this->assertSame(self::NUB, $incident->widget_id);
        $this->assertSame(self::CONTENT, $incident->content_id);
        $wouldBe = AttemptRecord::recordBytes([self::MCQ => $a, self::NUB => $b]);
        $this->assertSame([
            'attemptBytes' => $wouldBe,
            'capacityBytes' => 4096,
            'capacityProvenance' => 'webnubs-laravel-database',
            'overageBytes' => $wouldBe - 4096,
            'valueBytes' => strlen($b),
            'framingBytes' => AttemptRecord::framingBytes([self::MCQ, self::NUB]),
        ], $incident->detail);
    }

    #[Test]
    public function a_record_of_exactly_the_capacity_is_accepted_and_one_byte_more_is_not(): void
    {
        config(['webnubs.delivery.capacity_bytes' => 4096]);
        $store = $this->store();
        $framing = AttemptRecord::framingBytes([self::NUB]);
        $fits = json_encode(str_repeat('x', 4096 - $framing - 2));
        $over = json_encode(str_repeat('x', 4096 - $framing - 1));

        $this->assertSame(4096, AttemptRecord::recordBytes([self::NUB => $fits]));
        $this->assertTrue($store->write($this->scope(self::LEARNER, self::NUB), $fits)->accepted);
        $this->assertFalse($store->write($this->scope(self::LEARNER, self::NUB), $over)->accepted);
        $this->assertSame($fits, $store->read($this->scope(self::LEARNER, self::NUB)));
    }

    #[Test]
    public function the_budget_counts_bytes_not_characters(): void
    {
        config(['webnubs.delivery.capacity_bytes' => 4096]);
        $store = $this->store();
        $scope = $this->scope(self::LEARNER, self::NUB);

        $multibyte = $this->canonical(json_encode(str_repeat('é', 3000), JSON_UNESCAPED_UNICODE));
        $this->assertSame(3002, mb_strlen($multibyte));
        $this->assertSame(6002, strlen($multibyte));
        $this->assertSame('budget', $store->write($scope, $multibyte)->code);

        $this->assertTrue($store->write($scope, $this->canonical(json_encode(str_repeat('e', 3000))))->accepted);
    }

    #[Test]
    public function learners_are_isolated_in_rows_reads_and_budgets(): void
    {
        config(['webnubs.delivery.capacity_bytes' => 4096]);
        $store = $this->store();
        $big = $this->canonical(json_encode(str_repeat('a', 3000)));

        $this->assertTrue($store->write($this->scope('learner-a', self::NUB), $big)->accepted);
        $this->assertTrue($store->write($this->scope('learner-b', self::NUB), '"b"')->accepted);
        // B's second widget would not fit beside A's big value, but A's rows are not B's attempt.
        $this->assertTrue($store->write($this->scope('learner-b', self::MCQ), $big)->accepted);

        $this->assertSame(3, LearnerState::count());
        $this->assertSame($big, $store->read($this->scope('learner-a', self::NUB)));
        $this->assertSame('"b"', $store->read($this->scope('learner-b', self::NUB)));
        $this->assertNull($store->read($this->scope('learner-a', self::MCQ)));
    }

    #[Test]
    public function content_ids_are_isolated(): void
    {
        $store = $this->store();

        $this->assertTrue($store->write($this->scope(self::LEARNER, self::NUB), '"one"')->accepted);
        $this->assertNull($store->read(new StateScope(self::LEARNER, 'another-content', self::NUB)));
    }

    #[Test]
    public function stored_text_is_measured_canonically_whatever_the_driver_hands_back(): void
    {
        config(['webnubs.delivery.capacity_bytes' => 4096]);
        // The shape MySQL hands a JSON column back in: spaces after separators and an escape.
        DB::table('webnubs_learner_states')->insert([
            'learner_key' => self::LEARNER,
            'content_id' => self::CONTENT,
            'widget_id' => self::MCQ,
            'value' => '{"a": "é", "b": [1, 2]}',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $canonicalMcq = '{"a":"é","b":[1,2]}';
        $framing = AttemptRecord::framingBytes([self::MCQ, self::NUB]);
        $room = 4096 - $framing - strlen($canonicalMcq);
        $fits = json_encode(str_repeat('x', $room - 2));
        $over = json_encode(str_repeat('x', $room - 1));

        $store = $this->store();
        $this->assertSame('budget', $store->write($this->scope(self::LEARNER, self::NUB), $over)->code);
        $this->assertTrue($store->write($this->scope(self::LEARNER, self::NUB), $fits)->accepted);
    }

    #[Test]
    public function a_failed_save_throws_and_commits_nothing(): void
    {
        $store = $this->store();
        $scope = $this->scope(self::LEARNER, self::NUB);
        $store->write($scope, '"before"');

        LearnerState::saving(fn () => throw new RuntimeException('disk full'));

        try {
            $store->write($scope, '"after"');
            $this->fail('A failed save must not report an outcome.');
        } catch (RuntimeException $e) {
            $this->assertSame('disk full', $e->getMessage());
        } finally {
            LearnerState::flushEventListeners();
        }

        $this->assertSame('"before"', $store->read($scope));
    }

    #[Test]
    public function a_capacity_below_the_floor_is_refused_at_construction(): void
    {
        config(['webnubs.delivery.capacity_bytes' => 4095]);

        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('STATE-010');

        $this->store();
    }

    #[Test]
    public function a_host_that_published_an_older_delivery_block_keeps_the_defaults_it_lacks(): void
    {
        config(['webnubs.delivery' => ['capacity_bytes' => 8192]]);
        $this->app->forgetInstance(StateStore::class);
        (new \WebNubs\Laravel\WebNubsServiceProvider($this->app))->register();

        $this->assertSame('webnubs-laravel-database', config('webnubs.delivery.capacity_provenance'));
        $this->assertSame(8192, $this->store()->capacityBytes());
    }

    private function store(): StateStore
    {
        return $this->app->make(StateStore::class);
    }

    private function scope(string $learner, string $widget): StateScope
    {
        return new StateScope($learner, self::CONTENT, $widget);
    }

    private function canonical(string $json): string
    {
        return AttemptRecord::encodeValue(AttemptRecord::decodeValue($json));
    }
}
