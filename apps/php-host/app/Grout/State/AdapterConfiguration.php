<?php

namespace App\Grout\State;

use App\Grout\Access\AccessTokens;
use App\Grout\Learner\LearnerResolver;
use App\Models\ContentInstance;
use Illuminate\Http\Request;

/**
 * The `persistence` block the page hands `boot.js` inside the inert `grout-data` JSON.
 *
 * The bearer token for the state, events and incidents endpoints travels here and nowhere else —
 * never in an inline script, and never into a framed page. It is scoped to this learner and this
 * content instance. The CSRF token travels only for the token refresh (POST /grout/tokens). The
 * learner key does NOT travel at all; the endpoints take it from the token.
 */
final readonly class AdapterConfiguration
{
    public function __construct(
        private StateStore $store,
        private LearnerResolver $learners,
        private AccessTokens $tokens,
    ) {}

    /**
     * The persistence block: `stateUrl`, `eventsUrl` and `incidentsUrl`; `token`, a bearer token
     * scoped to this request's page learner and this content instance, the only credential those
     * endpoints accept; `tokenRefreshUrl` and `csrfToken`, spent only on refreshing that token;
     * `capacityBytes` and `capacityProvenance`, read by the viewer.
     */
    public function for(Request $request, ContentInstance $content): array
    {
        // The session learner is minted here, on the page, and the token is bound to it: every
        // request the page's adapter makes then names this learner without touching the session.
        $learner = $this->learners->current($request);

        return [
            'stateUrl' => url('/grout/state'),
            'eventsUrl' => url('/grout/events'),
            'incidentsUrl' => url('/grout/incidents'),
            'csrfToken' => $request->session()->token(),
            'token' => $this->tokens->mint($learner, $content),
            'tokenRefreshUrl' => route('grout.tokens.store'),
            'capacityBytes' => $this->store->capacityBytes(),
            'capacityProvenance' => $this->store->capacityProvenance(),
        ];
    }
}
