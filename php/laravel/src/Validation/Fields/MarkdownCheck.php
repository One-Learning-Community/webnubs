<?php

namespace WebNubs\Laravel\Validation\Fields;

use Throwable;
use WebNubs\Laravel\Validation\Markdown\LinkTargets;
use WebNubs\Laravel\Validation\Markdown\MarkdownTier;

/**
 * A `markdown` or `markdown-inline` field: every link, image and reference-definition target is
 * an absolute `https` URL (TEXT-009, TEXT-010). A value that is not a string is left to the JSON
 * Schema keywords, as `@webnubs/content-validate` leaves it. Block syntax in an inline-tier value
 * is not refused (FORM-023): the inline tier reads it as text.
 */
final class MarkdownCheck
{
    /** @return string|null null when every target is allowed, otherwise why not */
    public static function check(mixed $value, MarkdownTier $tier): ?string
    {
        if (! is_string($value)) {
            return null;
        }

        try {
            $targets = LinkTargets::of($value, $tier);
        } catch (Throwable) {
            return 'This value could not be parsed as Markdown.';
        }

        foreach ($targets as $target) {
            $why = UrlCheck::check($target);
            if ($why !== null) {
                return "The link target \"{$target}\" is refused: {$why}";
            }
        }

        return null;
    }
}
