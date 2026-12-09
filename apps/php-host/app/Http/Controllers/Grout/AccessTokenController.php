<?php

namespace App\Http\Controllers\Grout;

use App\Grout\Access\AccessTokens;
use App\Grout\Learner\RequestLearnerResolver;
use App\Grout\Learner\SessionLearnerResolver;
use App\Http\Controllers\Controller;
use App\Models\ContentInstance;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * POST /grout/tokens: a fresh bearer token for one content instance. Session + CSRF, like any
 * same-origin write: this is how grout-host's own page answers the embedder's onAuthExpired.
 *
 * WHO THE LEARNER IS, IN ORDER:
 *  1. The learner of the token being replaced, when the request carries it and it is unexpired or
 *     expired within the refresh grace. The bearer endpoints do not touch the session, so a learner
 *     who works for longer than the session lifetime arrives here with a lapsed session; the token
 *     is what keeps them the same learner. A lapsed session is given that learner back.
 *  2. Otherwise the page learner, but only one that already exists (RequestLearnerResolver::
 *     knownPageLearner): a session learner the session already holds, or a platform's user.
 *  3. Otherwise 401. Never a new learner: minting one here would silently split one learner's
 *     attempt in two.
 *
 * Hidden (conformance) content is not found, so no token for it exists.
 */
class AccessTokenController extends Controller
{
    public function store(Request $request, AccessTokens $tokens, RequestLearnerResolver $learners): JsonResponse
    {
        $validated = $request->validate([
            'contentInstanceId' => ['required', 'string', 'max:255'],
            'token' => ['sometimes', 'string', 'max:255'],
        ]);
        $content = ContentInstance::where('public_id', $validated['contentInstanceId'])->firstOrFail();
        $session = $request->session();

        $previous = isset($validated['token']) ? $tokens->findForRefresh($validated['token']) : null;
        if ($previous !== null && ! hash_equals($previous->content_instance_id, $content->public_id)) {
            return response()->json(['ok' => false, 'code' => 'forbidden'], 403);
        }

        $learner = $previous?->learner_key ?? $learners->knownPageLearner($request);
        if (! is_string($learner) || $learner === '') {
            return response()->json(['ok' => false, 'code' => 'unauthenticated'], 401);
        }

        if ($previous !== null && ! $session->has(SessionLearnerResolver::SESSION_KEY)) {
            $session->put(SessionLearnerResolver::SESSION_KEY, $learner);
        }

        return response()->json(['token' => $tokens->mint($learner, $content)]);
    }
}
