<?php

namespace App\Http\Controllers\Grout;

use App\Grout\Learner\LearnerResolver;
use App\Grout\State\AttemptRecord;
use App\Grout\State\StateStore;
use App\Http\Controllers\Controller;
use App\Http\Requests\Grout\ScopedStateRequest;
use App\Http\Requests\Grout\WriteStateRequest;
use App\Models\ContentInstance;
use Illuminate\Http\JsonResponse;
use Throwable;

/**
 * GET and PUT /grout/state/{content}/{widget}: the adapter's readState and writeState.
 *
 * `ContentInstance $content` is in each signature for its binding, not for its use: implicit
 * route-model binding only resolves a parameter the action type-hints, and the requests'
 * envelope check relies on `{content}` already being the model (an unknown public_id 404s at
 * binding, before anything is decoded).
 */
class StateController extends Controller
{
    public function show(ContentInstance $content, ScopedStateRequest $request, StateStore $store, LearnerResolver $learners): JsonResponse
    {
        $stored = $store->read($request->scope($learners));

        return $stored === null
            ? response()->json(['ok' => true, 'found' => false])
            : response()->json(['ok' => true, 'found' => true, 'value' => AttemptRecord::decodeValue($stored)]);
    }

    /**
     * Never answers ok for a write that did not commit (STATE-015). A store failure is
     * recorded as a `transport` incident for the operator (STATE-018) and rethrown, so the
     * framework logs it and answers 5xx, which the adapter reports to the widget as
     * `transport`.
     */
    public function update(ContentInstance $content, WriteStateRequest $request, StateStore $store, LearnerResolver $learners): JsonResponse
    {
        $scope = $request->scope($learners);

        try {
            $outcome = $store->write($scope, $request->stateValue());
        } catch (Throwable $e) {
            try {
                $store->recordRefusal($scope, 'transport', ['error' => class_basename($e)]);
            } catch (Throwable) {
                // The store is failing; the rethrow below is what reaches the log.
            }

            throw $e;
        }

        return $outcome->accepted
            ? response()->json(['ok' => true])
            : response()->json(['ok' => false, 'code' => $outcome->code]);
    }
}
