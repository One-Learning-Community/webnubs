<?php

namespace WebNubs\Laravel\Delivery\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use WebNubs\Laravel\Delivery\Page\PlayerPolicy;

/**
 * Sets `Content-Security-Policy` from `PlayerPolicy::directives()`. Not registered globally: add it
 * to the routes of the pages that show the player. The nonce is read after the page is built, so it
 * is the one the page's inline scripts carry.
 */
final class PlayerPolicyHeader
{
    public function __construct(private readonly PlayerPolicy $policy) {}

    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);
        $response->headers->set('Content-Security-Policy', $this->policy->header($this->policy->directives()));

        return $response;
    }
}
