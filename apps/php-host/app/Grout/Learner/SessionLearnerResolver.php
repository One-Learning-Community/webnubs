<?php

namespace App\Grout\Learner;

use Illuminate\Http\Request;

/**
 * The default learner: anonymous, one per browser session.
 *
 * The key is 128 random bits kept IN the session under `grout.learner_key`. It is NOT the
 * session ID and is not derived from it, so rotating the session (`regenerate()`, which
 * keeps session data) does not orphan a learner's state, and nothing stored against a
 * learner can be used to reconstruct the session cookie.
 *
 * When the session expires the anonymous learner's rows are orphaned. That is inherent to
 * an anonymous learner; a platform that needs continuity rebinds LearnerResolver to its
 * authenticated user.
 */
final class SessionLearnerResolver implements LearnerResolver
{
    public const SESSION_KEY = 'grout.learner_key';

    public function current(Request $request): string
    {
        $session = $request->session();
        $key = $session->get(self::SESSION_KEY);

        if (! is_string($key) || preg_match('/\A[0-9a-f]{32}\z/', $key) !== 1) {
            $key = bin2hex(random_bytes(16));
            $session->put(self::SESSION_KEY, $key);
        }

        return $key;
    }
}
