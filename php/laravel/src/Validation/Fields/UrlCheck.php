<?php

namespace WebNubs\Laravel\Validation\Fields;

use Uri\WhatWg\Url;

/**
 * The scheme allowlist for a `url` field, an `asset-ref` field and a Markdown link target:
 * `https` only (TEXT-009), judged on the URL as the WHATWG URL Standard parses it (TEXT-010), as
 * a membership test rather than a pattern (TEXT-011). A relative reference is refused (FORM-047):
 * the parser, given no base, refuses it.
 */
final class UrlCheck
{
    public const ALLOWED_SCHEMES = ['https'];

    /** @return string|null null when allowed, otherwise why not */
    public static function check(mixed $value): ?string
    {
        if (! is_string($value)) {
            return 'This must be an absolute URL using the https scheme.';
        }

        $url = Url::parse($value);
        if ($url === null) {
            return 'This must be an absolute URL using the https scheme.';
        }

        $scheme = $url->getScheme();
        if (in_array($scheme, self::ALLOWED_SCHEMES, true)) {
            return null;
        }

        if ($scheme === 'http') {
            return 'This address uses http. It has to use https, even while you are testing on your own machine.';
        }

        return "The scheme \"{$scheme}:\" is not permitted. Links must use https.";
    }
}
