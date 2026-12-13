<?php

namespace WebNubs\Laravel\Delivery\Incidents;

use Illuminate\Support\Collection;
use WebNubs\Laravel\Delivery\Models\StateIncident;
use WebNubs\Laravel\Delivery\State\StateScope;

final class EloquentIncidentLog implements IncidentLog
{
    public function recordRefusal(StateScope $scope, string $code, array $detail): void
    {
        StateIncident::create([
            'learner_key' => $scope->learnerKey,
            'content_id' => $scope->contentId,
            'widget_id' => $scope->widgetId,
            'kind' => StateIncident::WRITE_REFUSED,
            'code' => $code,
            'detail' => $detail,
        ]);
    }

    /** The kind is forced, so a client reporting a discard can never file a `write_refused` incident. */
    public function recordDiscard(string $learnerKey, string $contentId, string $widgetId, string $reason): void
    {
        StateIncident::create([
            'learner_key' => $learnerKey,
            'content_id' => $contentId,
            'widget_id' => $widgetId,
            'kind' => StateIncident::DISCARDED,
            'code' => null,
            'reason' => $reason,
            'detail' => null,
        ]);
    }

    /** Kind, source and code are forced here; `$refusal` is the viewer's numeric report, validated by the request. */
    public function recordClientRefusal(string $learnerKey, string $contentId, string $widgetId, array $refusal): void
    {
        StateIncident::create([
            'learner_key' => $learnerKey,
            'content_id' => $contentId,
            'widget_id' => $widgetId,
            'kind' => StateIncident::WRITE_REFUSED,
            'source' => StateIncident::CLIENT_REPORTED,
            'code' => 'budget',
            'reason' => null,
            'detail' => $refusal,
        ]);
    }

    public function forLearner(string $learnerKey, string $contentId): Collection
    {
        return StateIncident::query()
            ->where('learner_key', $learnerKey)
            ->where('content_id', $contentId)
            ->orderByDesc('id')
            ->limit(50)
            ->get();
    }
}
