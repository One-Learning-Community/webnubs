<?php

namespace WebNubs\Laravel\Delivery\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use WebNubs\Laravel\Delivery\Page\PlayerPolicy;

/**
 * Sets `Content-Security-Policy` from `PlayerPolicy::frameDirectives()`: the frame document's
 * sandbox. Not registered globally; the frame route uses it. The nonce is read after the page is
 * built, so it is the one the document's inline scripts carry.
 */
final class FramePolicyHeader
{
    public function __construct(private readonly PlayerPolicy $policy) {}

    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);
        $response->headers->set('Content-Security-Policy', $this->policy->header($this->policy->frameDirectives()));

        return $response;
    }
}
