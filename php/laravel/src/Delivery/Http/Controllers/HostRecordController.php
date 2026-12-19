<?php

namespace WebNubs\Laravel\Delivery\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use WebNubs\Laravel\Delivery\Http\LearnerScope;
use WebNubs\Laravel\Delivery\Http\StateEndpoint;

/**
 * GET and PUT /{prefix}/host-record/{content}: the viewer's own record of what it observed, so a
 * container's running score and open gates survive a reload. The rules are StateEndpoint's.
 */
final class HostRecordController
{
    public function show(Request $request, string $content, LearnerScope $scopes, StateEndpoint $state): JsonResponse
    {
        return response()->json($state->readHostRecord($scopes->forHostRecord($request, $content)));
    }

    public function update(Request $request, string $content, LearnerScope $scopes, StateEndpoint $state): JsonResponse
    {
        return response()->json($state->writeHostRecord($scopes->forHostRecord($request, $content), $request->getContent()));
    }
}
