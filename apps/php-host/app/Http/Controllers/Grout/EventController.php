<?php

namespace App\Http\Controllers\Grout;

use App\Grout\Learner\LearnerResolver;
use App\Http\Controllers\Controller;
use App\Http\Requests\Grout\RecordEventRequest;
use App\Models\LearningEvent;
use Illuminate\Http\Response;

/**
 * POST /grout/events: the adapter's recordEvent.
 *
 * The event is stored as received and nothing is added to it (TELEMETRY-022/-023); the
 * learner join is the separate `learner_key` column. Nothing is de-duplicated: two identical
 * events are two rows (TELEMETRY-024/-025).
 */
class EventController extends Controller
{
    public function store(RecordEventRequest $request, LearnerResolver $learners): Response
    {
        LearningEvent::create([
            'learner_key' => $learners->current($request),
            'content_instance_id' => $request->content()->id,
            'widget_id' => $request->widgetId(),
            'verb' => $request->verb(),
            'event' => $request->canonicalEvent(),
        ]);

        return response()->noContent();
    }
}
