<?php

namespace WebNubs\Laravel\Authoring;

/**
 * The shape of a set of theme values, wherever one is taken: an entry's `tokens`, or a host's own
 * theme for a widget. Names are custom properties (`--` then letters, digits, `-` or `_`); values
 * are text of at most 128 characters (ENVELOPE-036). Whether a value suits its token's syntax is
 * the viewer's check, which ignores one that does not.
 */
final class ThemeValues
{
    public static function valid(mixed $values): bool
    {
        if (is_object($values)) {
            $values = get_object_vars($values);
        }
        if (! is_array($values) || ($values !== [] && array_is_list($values))) {
            return false;
        }
        foreach ($values as $name => $value) {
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
