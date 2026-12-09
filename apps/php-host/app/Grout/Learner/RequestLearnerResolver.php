<?php

namespace App\Grout\Learner;

use App\Http\Middleware\GroutBearer;
use Illuminate\Http\Request;

/**
 * A verified bearer token's learner when the request carries one (GroutBearer), else the PAGE
 * learner: the one a content page mints a token for.
 *
 * THE PAGE LEARNER IS THE SEAM A PLATFORM REBINDS, and it is reached through this class rather than
 * by rebinding LearnerResolver itself, because a bearer request's learner is its token's and must
 * stay so whatever the platform's users are:
 *
 *     $this->app->when(RequestLearnerResolver::class)
 *         ->needs(LearnerResolver::class)
 *         ->give(PlatformUserLearnerResolver::class);
 */
final readonly class RequestLearnerResolver implements LearnerResolver
{
    public function __construct(private LearnerResolver $page) {}

    public function current(Request $request): string
    {
        $key = $request->attributes->get(GroutBearer::LEARNER);

        return is_string($key) ? $key : $this->page->current($request);
    }

    /**
     * The page learner, if there already is one; never a new one. The session learner exists only
     * once the session holds it, and a token refresh must not invent one (AccessTokenController).
     * Any other page learner (a platform's signed-in user) is asked as usual.
     */
    public function knownPageLearner(Request $request): ?string
    {
        if ($this->page instanceof SessionLearnerResolver) {
            $key = $request->session()->get(SessionLearnerResolver::SESSION_KEY);

            return is_string($key) && $key !== '' ? $key : null;
        }

        return $this->page->current($request);
    }
}
