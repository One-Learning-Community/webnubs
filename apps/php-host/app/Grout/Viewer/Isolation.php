<?php

namespace App\Grout\Viewer;

use InvalidArgumentException;

/** Where the viewer runs: in the content page, or in one sandboxed frame behind grout-embed.js. */
enum Isolation: string
{
    case Inline = 'inline';
    case Frame = 'frame';

    public static function current(): self
    {
        $value = config('grout.isolation') ?? 'inline';

        return self::tryFrom((string) $value) ?? throw new InvalidArgumentException(
            "grout.isolation is \"{$value}\"; it must be \"inline\" or \"frame\" (GROUT_ISOLATION).",
        );
    }
}
