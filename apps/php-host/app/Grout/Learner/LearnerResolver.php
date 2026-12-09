<?php

namespace App\Grout\Learner;

use Illuminate\Http\Request;

/**
 * Who the current learner is, as an opaque key.
 *
 * THIS IS THE SEAM A REAL PLATFORM REBINDS. Every learner-state, telemetry and incident row
 * is scoped by the string this returns, and nothing else in the host reads a learner from a
 * request. A platform with authenticated users binds its own implementation in a service
 * provider and changes nothing else.
 *
 * The key is never serialised to the client: no JSON response, page or operator view
 * carries it.
 */
interface LearnerResolver
{
    public function current(Request $request): string;
}
