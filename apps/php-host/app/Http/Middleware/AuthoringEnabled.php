<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * D-10: the author routes exist only where authoring is switched on.
 *
 * There is no authentication on them yet, so anyone who can reach the host could change its
 * content. Every author route (the page, the save and the authoring files) therefore answers
 * 404, as though it did not exist, unless `grout.authoring.enabled` is strictly `true`, which by
 * default means only when APP_ENV is `local` (config/grout.php). A string "true" is not true.
 */
class AuthoringEnabled
{
    public function handle(Request $request, Closure $next): Response
    {
        if (config('grout.authoring.enabled') !== true) {
            abort(404);
        }

        return $next($request);
    }
}
