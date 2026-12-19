<?php

namespace WebNubs\Laravel\Delivery\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use stdClass;
use WebNubs\Laravel\Delivery\Content\ContentResolver;
use WebNubs\Laravel\Delivery\Http\LearnerScope;
use WebNubs\Laravel\Delivery\Http\Refusal;
use WebNubs\Laravel\Delivery\Models\PlacementResult;

/**
 * PUT /{prefix}/result/{content}: the result the viewer's onResult reported for one placed entry.
 *
 * The viewer computes it, a container's included (CONTAINER-009); this keeps the latest one per
 * learner, content and widget so the host can show it. An absent score is stored as absent with no
 * value, never as a zero (CONTAINER-015), and a body that would say otherwise is refused.
 */
final class ResultController
{
    public function update(Request $request, string $content, LearnerScope $scopes, ContentResolver $contents): JsonResponse
    {
        $scope = $scopes->forHostRecord($request, $content);
        $body = $scopes->body($request);

        $widgetId = $body->widgetId ?? null;
        if (! is_string($widgetId) || $widgetId === '') {
            throw Refusal::unprocessable('widgetId', 'widgetId must be a non-empty string.');
        }

        $score = $body->score ?? null;
        if (! $score instanceof stdClass) {
            throw Refusal::unprocessable('score', 'score must be an object.');
        }
        $state = $score->state ?? null;
        if ($state === 'scored') {
            $value = $score->value ?? null;
            if (! (is_int($value) || is_float($value)) || $value < 0 || $value > 1) {
                throw Refusal::unprocessable('score.value', 'A scored result carries a value from 0 to 1.');
            }
        } elseif ($state === 'absent') {
            if (property_exists($score, 'value')) {
                throw Refusal::unprocessable('score.value', 'An absent score carries no value.');
            }
            $value = null;
        } else {
            throw Refusal::unprocessable('score.state', 'score.state must be "scored" or "absent".');
        }

        if (! is_bool($body->ungradable ?? null)) {
            throw Refusal::unprocessable('ungradable', 'ungradable must be a boolean.');
        }
        $aspects = $body->aspects ?? null;
        foreach (['attempted', 'responded', 'complete'] as $aspect) {
            if (! $aspects instanceof stdClass || ! is_bool($aspects->{$aspect} ?? null)) {
                throw Refusal::unprocessable('aspects', 'aspects must carry attempted, responded and complete as booleans.');
            }
        }

        if (! $contents->find($scope->contentId)?->hasWidget($widgetId)) {
            throw Refusal::notFound();
        }

        PlacementResult::updateOrCreate(
            ['learner_key' => $scope->learnerKey, 'content_id' => $scope->contentId, 'widget_id' => $widgetId],
            [
                'score_state' => $state,
                'score_value' => $value,
                'ungradable' => $body->ungradable,
                'attempted' => $aspects->attempted,
                'responded' => $aspects->responded,
                'complete' => $aspects->complete,
            ],
        );

        return response()->json(['ok' => true]);
    }
}
