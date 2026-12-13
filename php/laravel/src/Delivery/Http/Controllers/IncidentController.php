<?php

namespace WebNubs\Laravel\Delivery\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Http\Response;
use WebNubs\Laravel\Delivery\Http\IncidentIntake;

/** POST /{prefix}/incidents. The rules are IncidentIntake's. */
final class IncidentController
{
    public function store(Request $request, IncidentIntake $incidents): Response
    {
        $incidents->accept($request);

        return response()->noContent();
    }
}
