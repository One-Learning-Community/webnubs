<?php

namespace App\Grout\Runtime;

use Illuminate\Http\Response;
use RuntimeException;

/**
 * There is no active runtime build, so there is no import map to give a page. The page
 * refuses clearly rather than rendering a map that points nowhere.
 *
 * The body names the command and no filesystem path; `$reason` is for logs only.
 */
final class RuntimeNotBuilt extends RuntimeException
{
    public const BODY = 'The Grout runtime has not been built on this host. Run `php artisan grout:runtime`.';

    public function __construct(public readonly string $reason = 'no active runtime build')
    {
        parent::__construct(self::BODY);
    }

    public function render(): Response
    {
        return response(self::BODY, 503, ['Content-Type' => 'text/plain; charset=utf-8']);
    }
}
