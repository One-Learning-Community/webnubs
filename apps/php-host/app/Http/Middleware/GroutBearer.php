<?php

namespace App\Http\Middleware;

use App\Grout\Access\AccessTokens;
use App\Models\ContentInstance;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * The only credential on the state, events and incidents endpoints: a bearer token scoped to one
 * learner and one content instance. Runs BEFORE route-model binding (bootstrap/app.php), so an
 * unauthenticated caller learns nothing about which content exists, and the scope check compares
 * the raw public id the request names. A body that names no content passes to validation (422).
 */
final class GroutBearer
{
    public const LEARNER = 'grout.learner_key';

    public const CONTENT = 'grout.content_instance_id';

    public function __construct(private readonly AccessTokens $tokens) {}

    public function handle(Request $request, Closure $next): Response
    {
        $plain = $request->bearerToken();
        $token = is_string($plain) ? $this->tokens->find($plain) : null;

        if ($token === null) {
            return response()->json(['ok' => false, 'code' => 'unauthenticated'], 401);
        }

        // The raw public id while this runs before binding, as it is meant to; a bound model if the
        // order ever regresses (compared by its public id, never skipped); anything else fails
        // closed. Routes without {content} name it in the body.
        $named = $request->route('content');
        if ($named instanceof ContentInstance) {
            $named = $named->public_id;
        } elseif ($named !== null && ! is_string($named)) {
            return response()->json(['ok' => false, 'code' => 'forbidden'], 403);
        }
        if ($named === null) {
            $named = $request->json('contentInstanceId');
        }

        if (is_string($named) && ! hash_equals($token->content_instance_id, $named)) {
            return response()->json(['ok' => false, 'code' => 'forbidden'], 403);
        }

        $request->attributes->set(self::LEARNER, $token->learner_key);
        $request->attributes->set(self::CONTENT, $token->content_instance_id);

        return $next($request);
    }
}
