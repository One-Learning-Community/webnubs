<?php

namespace WebNubs\Laravel\Delivery\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use WebNubs\Laravel\Delivery\Http\LearnerScope;
use WebNubs\Laravel\Delivery\Http\StateEndpoint;

/** GET and PUT /{prefix}/state/{content}/{widget}. The rules are StateEndpoint's. */
final class StateController
{
    public function show(Request $request, string $content, string $widget, LearnerScope $scopes, StateEndpoint $state): JsonResponse
    {
        return response()->json($state->read($scopes->forState($request, $content, $widget)));
    }

    public function update(Request $request, string $content, string $widget, LearnerScope $scopes, StateEndpoint $state): JsonResponse
    {
        return response()->json($state->write($scopes->forState($request, $content, $widget), $request->getContent()));
    }
}
