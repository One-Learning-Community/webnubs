<?php

namespace WebNubs\Laravel\Delivery\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Http\Response;
use WebNubs\Laravel\Delivery\Http\EventIntake;

/** POST /{prefix}/events. The rules are EventIntake's. */
final class EventController
{
    public function store(Request $request, EventIntake $events): Response
    {
        $events->accept($request);

        return response()->noContent();
    }
}
