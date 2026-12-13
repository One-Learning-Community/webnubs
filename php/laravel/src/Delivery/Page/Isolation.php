<?php

namespace WebNubs\Laravel\Delivery\Page;

use InvalidArgumentException;

/** Where the viewer runs: in the content page, or in one sandboxed frame behind grout-embed.js. */
enum Isolation: string
{
    case Inline = 'inline';
    case Frame = 'frame';

    public static function current(): self
    {
        $value = config('webnubs.delivery.isolation') ?? 'inline';

        return self::tryFrom((string) $value) ?? throw new InvalidArgumentException(
            "webnubs.delivery.isolation is \"{$value}\"; it must be \"inline\" or \"frame\".",
        );
    }
}
