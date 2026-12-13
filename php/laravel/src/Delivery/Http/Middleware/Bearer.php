<?php

namespace WebNubs\Laravel\Delivery\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use WebNubs\Laravel\Delivery\Access\AccessTokens;
use WebNubs\Laravel\Delivery\Http\IncidentIntake;
use WebNubs\Laravel\Delivery\Http\Refusal;

/**
 * The only credential on the state, events and incidents endpoints: a bearer token scoped to one
 * learner and one content id. No session, no CSRF. An unauthenticated caller learns nothing about
 * which content exists: the token is checked before any content is looked up, and the scope check
 * compares the raw content id the request names.
 */
final class Bearer
{
    public const LEARNER = 'webnubs.learner_key';

    public const CONTENT = 'webnubs.content_id';

    public function __construct(private readonly AccessTokens $tokens) {}

    public function handle(Request $request, Closure $next): Response
    {
        $plain = $request->bearerToken();
        $token = is_string($plain) ? $this->tokens->find($plain) : null;

        if ($token === null) {
            return Refusal::unauthenticated()->render();
        }

        // `{content}` is a raw string. A route that has none names it in the body; a body that
        // names none passes on to the endpoint, which answers 422.
        $named = $request->route('content');
        if ($named !== null && ! is_string($named)) {
            return Refusal::forbidden()->render();
        }
        // An oversized body is never decoded here: the intake refuses it by its raw length.
        $named ??= strlen($request->getContent()) > self::bodyCap() ? null : $request->json('contentInstanceId');

        if (is_string($named) && ! hash_equals($token->contentId, $named)) {
            return Refusal::forbidden()->render();
        }

        $request->attributes->set(self::LEARNER, $token->learnerKey);
        $request->attributes->set(self::CONTENT, $token->contentId);

        return $next($request);
    }

    /** The larger of the events and incidents body caps. */
    private static function bodyCap(): int
    {
        return max((int) config('webnubs.delivery.max_event_bytes'), IncidentIntake::MAX_BODY_BYTES);
    }
}
