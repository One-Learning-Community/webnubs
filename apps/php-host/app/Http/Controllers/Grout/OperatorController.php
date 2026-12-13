<?php

namespace App\Http\Controllers\Grout;

use App\Grout\OperatorSummary;
use App\Http\Controllers\Controller;
use App\Models\ContentInstance;
use Illuminate\Contracts\View\View;
use Illuminate\Http\Request;
use WebNubs\Laravel\Delivery\Learner\LearnerResolver;
use WebNubs\Laravel\Delivery\Page\RuntimeImportMap;

/**
 * GET /operator/content/{content}: a single-learner debug view, NOT an access-controlled
 * operator console. It shows only what this browser session's anonymous learner has stored;
 * there is no learner parameter, so there is no way to ask it about anyone else.
 */
class OperatorController extends Controller
{
    public function show(ContentInstance $content, Request $request, LearnerResolver $learners, OperatorSummary $summary, RuntimeImportMap $runtime): View
    {
        return view('operator.show', [
            'content' => $content,
            'summary' => $summary->for($learners->current($request), $content->public_id),
            'substrates' => $runtime->substrates(),
        ]);
    }
}
