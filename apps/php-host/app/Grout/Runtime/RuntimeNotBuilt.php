<?php

namespace App\Grout\Runtime;

use RuntimeException;

/**
 * There is no active build to serve (the author page's studio build). The caller answers with its
 * own message naming the command; `$reason` is for logs only, so no filesystem path is ever shown.
 */
final class RuntimeNotBuilt extends RuntimeException
{
    public function __construct(public readonly string $reason = 'no active build')
    {
        parent::__construct("No active build: {$reason}.");
    }
}
