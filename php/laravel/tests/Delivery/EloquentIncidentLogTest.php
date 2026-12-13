<?php

namespace Tests\Delivery;

use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Delivery\Incidents\EloquentIncidentLog;
use WebNubs\Laravel\Delivery\Incidents\IncidentLog;
use WebNubs\Laravel\Delivery\Models\StateIncident;
use WebNubs\Laravel\Delivery\State\StateScope;

class EloquentIncidentLogTest extends PackageTestCase
{
    private function log(): IncidentLog
    {
        return $this->app->make(IncidentLog::class);
    }

    #[Test]
    public function the_default_log_is_eloquent(): void
    {
        $this->assertInstanceOf(EloquentIncidentLog::class, $this->log());
    }

    #[Test]
    public function a_refusal_is_recorded_for_the_operator(): void
    {
        $this->log()->recordRefusal(new StateScope('learner-a', 'demo', 'w1'), 'payload', ['error' => 'Syntax error']);

        $incident = StateIncident::sole();
        $this->assertSame('write_refused', $incident->kind);
        $this->assertSame('payload', $incident->code);
        $this->assertSame('learner-a', $incident->learner_key);
        $this->assertSame('demo', $incident->content_id);
        $this->assertNull($incident->source);
        $this->assertSame(['error' => 'Syntax error'], $incident->detail);
    }

    #[Test]
    public function a_discard_is_forced_to_the_discarded_kind(): void
    {
        $this->log()->recordDiscard('learner-a', 'demo', 'w1', 'migration failed');

        $incident = StateIncident::sole();
        $this->assertSame('discarded', $incident->kind);
        $this->assertNull($incident->code);
        $this->assertSame('migration failed', $incident->reason);
        $this->assertNull($incident->detail);
    }

    #[Test]
    public function a_client_refusal_is_marked_client_reported_and_forced_to_budget(): void
    {
        $detail = ['attemptBytes' => 5000, 'capacityBytes' => 4096];
        $this->log()->recordClientRefusal('learner-a', 'demo', 'w1', $detail);

        $incident = StateIncident::sole();
        $this->assertSame('write_refused', $incident->kind);
        $this->assertSame('client-reported', $incident->source);
        $this->assertSame('budget', $incident->code);
        $this->assertSame($detail, $incident->detail);
    }

    #[Test]
    public function for_learner_returns_that_learners_incidents_for_that_content_newest_first(): void
    {
        $log = $this->log();
        $log->recordDiscard('learner-a', 'demo', 'w1', 'first');
        $log->recordDiscard('learner-a', 'demo', 'w1', 'second');
        $log->recordDiscard('learner-b', 'demo', 'w1', 'other learner');
        $log->recordDiscard('learner-a', 'elsewhere', 'w1', 'other content');

        $found = $log->forLearner('learner-a', 'demo');

        $this->assertSame(['second', 'first'], $found->pluck('reason')->all());
        $this->assertContainsOnlyInstancesOf(StateIncident::class, $found);
    }
}
