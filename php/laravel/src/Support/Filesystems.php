<?php

namespace WebNubs\Laravel\Support;

/**
 * Staging lives outside the web root (under storage/), and is moved into public/ by
 * `rename()` or `link()`. Both are atomic, and `link()` possible at all, only within one
 * filesystem, so callers check this before relying on either and refuse otherwise.
 */
final class Filesystems
{
    /** Whether two existing paths are on the same device. A missing path is never the same. */
    public static function same(string $a, string $b): bool
    {
        $one = @stat($a);
        $two = @stat($b);

        return $one !== false && $two !== false && $one['dev'] === $two['dev'];
    }
}
