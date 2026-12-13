<?php

namespace WebNubs\Laravel\Support;

/**
 * RFC 6901 JSON Pointers, as plain strings. Never URI-encoded: a property named `a b` is `/a b`.
 */
final class Pointer
{
    /** The pointer one token below `$pointer`. `~` is escaped before `/`, as RFC 6901 requires. */
    public static function append(string $pointer, string|int $token): string
    {
        return $pointer.'/'.str_replace(['~', '/'], ['~0', '~1'], (string) $token);
    }

    /** Whether `$ancestor` sits strictly above `$pointer`, by whole tokens. */
    public static function isAncestor(string $ancestor, string $pointer): bool
    {
        if ($ancestor === $pointer) {
            return false;
        }

        return $ancestor === '' || str_starts_with($pointer, $ancestor.'/');
    }

    /** @return list<string> the unescaped tokens of a pointer */
    public static function tokens(string $pointer): array
    {
        if ($pointer === '') {
            return [];
        }

        return array_map(
            fn (string $t) => str_replace(['~1', '~0'], ['/', '~'], $t),
            explode('/', substr($pointer, 1)),
        );
    }
}
