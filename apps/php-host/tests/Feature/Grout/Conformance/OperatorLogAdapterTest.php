<?php

namespace Tests\Feature\Grout\Conformance;

use App\Models\ContentInstance;
use Database\Seeders\ConformanceContentSeeder;
use Database\Seeders\DemoContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;
use WebNubs\Laravel\Delivery\Incidents\IncidentLog;
use WebNubs\Laravel\Delivery\Models\StateIncident;

/**
 * `grout:conformance:operator-log` (D-04): the operator page's own data source, IncidentLog's
 * forLearner, read for every learner holding an incident on a conformance instance, and
 * translated into the tier's `{kind, detail}` records. Nothing else is read.
 */
class OperatorLogAdapterTest extends TestCase
{
    use RefreshDatabase;

    private const WANT_BOTH = '{"want":["state-discard","state-write-failed"]}';

    protected function setUp(): void
    {
        parent::setUp();

        config(['grout.conformance.enabled' => true]);
        $this->seed(DemoContentSeeder::class);
        $this->seed(ConformanceContentSeeder::class);
    }

    #[Test]
    public function incidents_on_conformance_content_become_records_of_the_wanted_kinds(): void
    {
        $budget = ContentInstance::where('public_id', 'grout-conformance-state-budget')->sole();
        $keying = ContentInstance::where('public_id', 'grout-conformance-state-keying-a')->sole();
        $real = ContentInstance::where('public_id', 'estimation-demo')->sole();

        $this->incident($budget, str_repeat('a', 32), StateIncident::WRITE_REFUSED, 'budget', null);
        $this->incident($keying, str_repeat('b', 32), StateIncident::DISCARDED, null, 'unknown-version');
        $this->incident($real, str_repeat('c', 32), StateIncident::WRITE_REFUSED, 'budget', null, 'estimation-earth-circumference');

        [$status, $answer] = $this->adapter(self::WANT_BOTH);

        $this->assertSame(0, $status);
        $this->assertSame('records', $answer->outcome);
        $kinds = array_map(fn (object $r) => $r->kind, $answer->records);
        sort($kinds);
        $this->assertSame(['state-discard', 'state-write-failed'], $kinds);

        $text = json_encode($answer->records);
        $this->assertStringContainsString('grout-host-probe', $text);
        $this->assertStringContainsString('budget', $text);
        $this->assertStringContainsString('unknown-version', $text);
        $this->assertStringNotContainsString('estimation-earth-circumference', $text, 'an incident on real content was returned');

        foreach ($answer->records as $record) {
            $this->assertSame(['kind', 'detail'], array_keys((array) $record));
            $this->assertIsString($record->detail);
        }

        [, $only] = $this->adapter('{"want":["state-write-failed"]}');
        $this->assertSame(['state-write-failed'], array_map(fn (object $r) => $r->kind, $only->records));
    }

    #[Test]
    public function a_client_reported_refusal_is_a_write_failed_record_that_says_who_reported_it(): void
    {
        $budget = ContentInstance::where('public_id', 'grout-conformance-state-budget')->sole();
        $this->app->make(IncidentLog::class)->recordClientRefusal(str_repeat('a', 32), $budget->public_id, 'grout-host-probe', [
            'bytes' => 69810, 'attemptTotalBytes' => 70103, 'shortfallBytes' => 4567,
            'capacityBytes' => 65536, 'committedBytes' => 256, 'hostBookkeepingBytes' => 37,
        ]);

        [$status, $answer] = $this->adapter(self::WANT_BOTH);

        $this->assertSame(0, $status);
        $this->assertCount(1, $answer->records);
        $this->assertSame('state-write-failed', $answer->records[0]->kind);
        $this->assertStringContainsString('client-reported', $answer->records[0]->detail);
    }

    #[Test]
    public function an_empty_log_answers_no_records_and_exits_zero(): void
    {
        [$status, $answer] = $this->adapter(self::WANT_BOTH);

        $this->assertSame(0, $status);
        $this->assertEquals((object) ['outcome' => 'records', 'records' => []], $answer);
    }

    #[Test]
    public function it_reads_through_the_containers_incident_log(): void
    {
        $budget = ContentInstance::where('public_id', 'grout-conformance-state-budget')->sole();
        $this->incident($budget, str_repeat('a', 32), StateIncident::WRITE_REFUSED, 'budget', null);

        $calls = 0;
        $real = $this->app->make(IncidentLog::class);
        $this->app->bind(IncidentLog::class, function () use (&$calls, $real) {
            $calls++;

            return $real;
        });

        [$status] = $this->adapter(self::WANT_BOTH);

        $this->assertSame(0, $status);
        $this->assertGreaterThan(0, $calls, 'the adapter did not resolve IncidentLog from the container');
    }

    #[Test]
    public function input_that_is_not_a_json_object_or_is_too_large_exits_non_zero(): void
    {
        foreach (['{nope', '[]', '7', '"x"', 'null', '', str_repeat(' ', 8 * 1024 * 1024 + 1).'{}'] as $stdin) {
            [$status] = $this->adapter($stdin, decode: false);
            $this->assertNotSame(0, $status, 'accepted: '.substr($stdin, 0, 20));
        }
    }

    #[Test]
    public function it_refuses_and_says_why_unless_conformance_is_strictly_enabled(): void
    {
        foreach ([false, 'true'] as $flag) {
            config(['grout.conformance.enabled' => $flag]);

            [$status, $output] = $this->adapter(self::WANT_BOTH, decode: false);

            $this->assertNotSame(0, $status);
            $this->assertStringContainsString('grout.conformance.enabled', $output);
        }
    }

    /** @return array{0: int, 1: mixed} */
    private function adapter(string $stdin, bool $decode = true): array
    {
        $this->app->instance('grout.conformance.stdin', fn () => $stdin);
        $status = Artisan::call('grout:conformance:operator-log');
        $output = Artisan::output();

        return [$status, $decode ? json_decode($output, false, flags: JSON_THROW_ON_ERROR) : $output];
    }

    private function incident(ContentInstance $content, string $learner, string $kind, ?string $code, ?string $reason, string $widget = 'grout-host-probe'): void
    {
        StateIncident::create([
            'learner_key' => $learner,
            'content_id' => $content->public_id,
            'widget_id' => $widget,
            'kind' => $kind,
            'code' => $code,
            'reason' => $reason,
            'detail' => $code === null ? null : ['attemptBytes' => 70000, 'capacityBytes' => 65536],
        ]);
    }
}
