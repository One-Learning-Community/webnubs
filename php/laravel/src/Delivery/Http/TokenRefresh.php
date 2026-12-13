<?php

namespace WebNubs\Laravel\Delivery\Http;

use Illuminate\Http\Request;
use WebNubs\Laravel\Delivery\Access\AccessTokens;
use WebNubs\Laravel\Delivery\Content\ContentResolver;
use WebNubs\Laravel\Delivery\Learner\LearnerResolver;
use WebNubs\Laravel\Delivery\Learner\SessionLearnerResolver;

/**
 * A fresh bearer token for one content id. Session + CSRF, like any same-origin write: this is how
 * a page answers the embedder's onAuthExpired.
 *
 * WHO THE LEARNER IS, IN ORDER:
 *  1. The learner of the token being replaced, when the request carries it and it is unexpired or
 *     expired within the refresh grace. The bearer endpoints do not touch the session, so a learner
 *     who works for longer than the session lifetime arrives here with a lapsed session; the token
 *     is what keeps them the same learner. When the page's resolver is `SessionLearnerResolver`, a
 *     lapsed session is given that learner back.
 *  2. Otherwise the page learner, but only one that already exists (`LearnerResolver::known`).
 *  3. Otherwise 401. Never a new learner: minting one here would silently split one learner's
 *     attempt in two.
 *
 * Content the resolver does not find (unknown, or a draft) gets no token.
 */
final class TokenRefresh
{
    public function __construct(
        private readonly ContentResolver $content,
        private readonly LearnerResolver $learners,
        private readonly AccessTokens $tokens,
    ) {}

    /** @return array{token: string} */
    public function refresh(Request $request): array
    {
        $contentId = $request->input('contentInstanceId');
        if (! is_string($contentId) || $contentId === '' || strlen($contentId) > 255) {
            throw Refusal::unprocessable('contentInstanceId', 'contentInstanceId is required and must be a string of at most 255 characters.');
        }

        $plain = $request->input('token');
        if ($request->has('token') && (! is_string($plain) || strlen($plain) > 255)) {
            throw Refusal::unprocessable('token', 'token must be a string of at most 255 characters.');
        }

        $content = $this->content->find($contentId) ?? throw Refusal::notFound();

        $previous = is_string($plain) ? $this->tokens->findForRefresh($plain) : null;
        if ($previous !== null && ! hash_equals($previous->contentId, $content->id)) {
            throw Refusal::forbidden();
        }

        $learner = $previous?->learnerKey ?? $this->learners->known($request);
        if (! is_string($learner) || $learner === '') {
            throw Refusal::unauthenticated();
        }

        if ($previous !== null
            && $this->learners instanceof SessionLearnerResolver
            && ! $request->session()->has(SessionLearnerResolver::SESSION_KEY)) {
            $request->session()->put(SessionLearnerResolver::SESSION_KEY, $learner);
        }

        return ['token' => $this->tokens->mint($learner, $content->id)];
    }
}
