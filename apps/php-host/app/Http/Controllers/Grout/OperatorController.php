<?php

namespace App\Http\Controllers\Grout;

use App\Grout\Learner\LearnerResolver;
use App\Grout\State\StateStore;
use App\Grout\Viewer\SubstrateClaims;
use App\Http\Controllers\Controller;
use App\Models\ContentInstance;
use Illuminate\Contracts\View\View;
use Illuminate\Http\Request;

/**
 * GET /operator/content/{content}: a single-learner debug view, NOT an access-controlled
 * operator console. It shows only what this browser session's anonymous learner has stored;
 * there is no learner parameter, so there is no way to ask it about anyone else.
 */
class OperatorController extends Controller
{
    public function show(ContentInstance $content, Request $request, LearnerResolver $learners, StateStore $store, SubstrateClaims $substrates): View
    {
        return view('operator.show', [
            'content' => $content,
            'summary' => $store->attemptSummary($learners->current($request), $content),
            'substrates' => $substrates->all(),
        ]);
    }
}
