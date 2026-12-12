<?php

namespace App\Grout\Authoring;

use stdClass;

/**
 * The shape a set of theming-token values must have wherever this host takes one: an entry's
 * `tokens` at compose publish and at the author page's save, and a host theme on the Widgets
 * page. Names are custom properties (`--` then letters, digits, `-` or `_`); values are text of
 * at most 128 characters (ENVELOPE-036). Shape only: whether a value suits its token's declared
 * syntax is the viewer's check, which ignores one that does not, with a diagnostic.
 */
final class TokenShape
{
    public static function valid(mixed $tokens): bool
    {
        if ($tokens instanceof stdClass) {
            $tokens = get_object_vars($tokens);
        }
        if (! is_array($tokens) || ($tokens !== [] && array_is_list($tokens))) {
            return false;
        }
        foreach ($tokens as $name => $value) {
            if (! is_string($name) || preg_match('/^--[A-Za-z0-9_-]+$/D', $name) !== 1) {
                return false;
            }
            if (! is_string($value) || mb_strlen($value) > 128) {
                return false;
            }
        }

        return true;
    }
}
