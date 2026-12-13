<?php

namespace WebNubs\Laravel\Delivery\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use WebNubs\Laravel\Delivery\Http\TokenRefresh;

/** POST /{prefix}/tokens. The rules are TokenRefresh's. */
final class TokenController
{
    public function store(Request $request, TokenRefresh $refresh): JsonResponse
    {
        return response()->json($refresh->refresh($request));
    }
}
