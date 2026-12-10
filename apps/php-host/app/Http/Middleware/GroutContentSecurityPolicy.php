<?php

namespace App\Http\Middleware;

use App\Grout\Csp\CspNonce;
use App\Grout\Viewer\Isolation;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * The CSP a Grout host page needs. Two entries in script-src are load-bearing
 * and they are unrelated needs that happen to collide in one directive:
 *
 *  - `blob:` — the viewer fetches a widget's bytes, digests them against the
 *    install record, and imports what it verified from a blob: URL built out
 *    of those same bytes. Without it nothing evaluates.
 *    See packages/viewer/README.md §1 for what this relaxation costs.
 *
 *  - the nonce — `<script type="importmap">` is an INLINE script. Without a
 *    nonce the browser silently drops the whole map, and the symptom is every
 *    widget failing with "Failed to resolve module specifier 'lit'", which
 *    reads like a bundling fault in the widget (F-07). Never reach for
 *    'unsafe-inline' instead: it would cover every inline script on the page.
 *
 * In frame mode (GROUT_ISOLATION=frame) the content page's outer document runs no viewer and
 * imports nothing from a blob: URL, so it drops blob: and may frame only this host's own frame
 * document (GroutFrameContentSecurityPolicy is that document's policy).
 */
class GroutContentSecurityPolicy
{
    public function __construct(private readonly CspNonce $nonce) {}

    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        if (Isolation::current() === Isolation::Frame && $request->routeIs('content.show')) {
            $response->headers->set('Content-Security-Policy', implode('; ', [
                "default-src 'self'",
                "script-src 'self' 'nonce-{$this->nonce->value()}'",
                "style-src 'self' 'nonce-{$this->nonce->value()}'",
                "img-src 'self' data:",
                "connect-src 'self'",
                'frame-src '.GroutFrameContentSecurityPolicy::hostOrigin(),
            ]));

            return $response;
        }

        $response->headers->set('Content-Security-Policy', implode('; ', [
            "default-src 'self'",
            "script-src 'self' blob: 'nonce-{$this->nonce->value()}'",
            "style-src 'self' 'nonce-{$this->nonce->value()}'",
            "img-src 'self' data:",
            "connect-src 'self'",
        ]));

        return $response;
    }
}
