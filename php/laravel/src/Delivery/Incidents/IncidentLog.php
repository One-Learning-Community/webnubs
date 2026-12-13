<?php

namespace WebNubs\Laravel\Delivery\Incidents;

use Illuminate\Support\Collection;
use WebNubs\Laravel\Delivery\State\StateScope;

/** Where an operator can retrieve a refused write, a widget's discard, or a refusal the browser reported (STATE-007, -018). */
interface IncidentLog
{
    /** @param array<string, mixed> $detail */
    public function recordRefusal(StateScope $scope, string $code, array $detail): void;

    /** A widget-reported discard (STATE-007). */
    public function recordDiscard(string $learnerKey, string $contentId, string $widgetId, string $reason): void;

    /**
     * A budget refusal the browser's viewer made and reported. The server never saw that write, so
     * the report is the only way it reaches an operator.
     *
     * @param  array<string, int>  $refusal
     */
    public function recordClientRefusal(string $learnerKey, string $contentId, string $widgetId, array $refusal): void;

    /**
     * One learner's most recent incidents for one content id, newest first.
     *
     * @return Collection<int, \WebNubs\Laravel\Delivery\Models\StateIncident>
     */
    public function forLearner(string $learnerKey, string $contentId): Collection;
}
