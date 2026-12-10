<?php

namespace App\Http\Middleware;

use App\Grout\Csp\CspNonce;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * The frame document's policy. `sandbox allow-scripts` repeats the iframe attribute, so the
 * document is sandboxed even when opened top-level or framed without it. The host origin is
 * written out rather than `'self'`: in an opaque-origin document what `'self'` matches is not
 * something to depend on across engines. `blob:` and the nonce are the page's two needs, for the
 * same reasons GroutContentSecurityPolicy gives.
 */
final class GroutFrameContentSecurityPolicy
{
    public function __construct(private readonly CspNonce $nonce) {}

    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);
        $origin = self::hostOrigin();

        $response->headers->set('Content-Security-Policy', implode('; ', [
            'sandbox allow-scripts',
            "default-src 'none'",
            "script-src {$origin} blob: 'nonce-{$this->nonce->value()}'",
            "style-src {$origin} 'nonce-{$this->nonce->value()}'",
            "img-src {$origin} data:",
            "connect-src {$origin}",
            "base-uri 'none'",
            "form-action 'none'",
            "frame-ancestors {$origin}",
        ]));

        return $response;
    }

    /**
     * scheme://host[:port] of the URL generator's root: the same source as every route() and
     * asset() URL the page and the frame carry. Not raw APP_URL, which can disagree with the
     * scheme the site is served on (Herd serves https while APP_URL says http), and the origin
     * here has to match those URLs exactly or the frame's policy refuses its own modules.
     */
    public static function hostOrigin(): string
    {
        $url = parse_url(url('/'));
        $port = isset($url['port']) ? ":{$url['port']}" : '';

        return "{$url['scheme']}://{$url['host']}{$port}";
    }
}
