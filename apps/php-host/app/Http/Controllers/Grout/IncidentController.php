<?php

namespace App\Http\Controllers\Grout;

use App\Grout\Learner\LearnerResolver;
use App\Grout\State\StateStore;
use App\Http\Controllers\Controller;
use App\Http\Requests\Grout\ReportDiscardRequest;
use Illuminate\Http\Response;

/**
 * POST /grout/incidents: a widget-reported discard (STATE-007), which boot.js posts on hearing
 * `webnubs-state-discarded`, or a write the browser's viewer refused for budget (STATE-018),
 * which boot.js's operator logger posts on the viewer's allocator report. Both are recorded
 * where an operator can retrieve them; the refusal is marked client-reported.
 */
class IncidentController extends Controller
{
    public function store(ReportDiscardRequest $request, LearnerResolver $learners, StateStore $store): Response
    {
        $learner = $learners->current($request);

        if ($request->isRefusal()) {
            $store->recordClientRefusal($learner, $request->content(), $request->widgetId(), $request->refusal());
        } else {
            $store->recordDiscard($learner, $request->content(), $request->widgetId(), $request->reason());
        }

        return response()->noContent();
    }
}
