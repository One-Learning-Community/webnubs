<?php

namespace WebNubs\Laravel\Delivery\Learner;

use Illuminate\Http\Request;

/**
 * Who the current learner is, as an opaque key. The package binds none: a host binds its own
 * (an authenticated user's id) or `SessionLearnerResolver` for anonymous learners.
 *
 * Every learner-state, event and incident row is scoped by this string. The key is never sent to
 * the browser: no JSON response, page or data block carries it.
 */
interface LearnerResolver
{
    /**
     * The page learner, minting one if the host's scheme does. The key is 1 to 64 characters
     * (the `learner_key` columns are `string(64)`); `PlayerPage` refuses any other.
     */
    public function current(Request $request): string;

    /** The page learner only if one already exists. A token refresh must never mint one. */
    public function known(Request $request): ?string;
}
