<?php

namespace WebNubs\Laravel\Registry;

use RuntimeException;
use Throwable;

/** An install was refused. Nothing was copied and nothing was recorded. */
class InstallRefused extends RuntimeException
{
    public static function forModule(string $path, Throwable $reason): self
    {
        return new self("Module \"{$path}\": {$reason->getMessage()}", previous: $reason);
    }

    /**
     * One refusal that names the file, the rule and where in the file:
     * `<file> of <module>: <rule> at <pointer, or "(document root)">: <message>`.
     *
     * The one format for every "names the file, the rule and the path" refusal: the form schema
     * gate, the element manifest and the catalog check all use it.
     *
     * @param  string  $pointer  an RFC 6901 JSON pointer, already escaped (see pointer())
     */
    public static function atPointer(string $file, string $module, string $rule, string $pointer, string $message): self
    {
        return new self(self::line($file, $module, $rule, $pointer, $message));
    }

    /** @param list<string> $lines each from line() */
    public static function withLines(string $header, array $lines): self
    {
        return new self($header."\n".implode("\n", $lines));
    }

    public static function line(string $file, string $module, string $rule, string $pointer, string $message): string
    {
        $at = $pointer === '' ? '(document root)' : $pointer;

        return "{$file} of {$module}: {$rule} at {$at}: {$message}";
    }

    /** An RFC 6901 pointer from raw reference tokens: `~` becomes `~0` and `/` becomes `~1`. */
    public static function pointer(string|int ...$tokens): string
    {
        return implode('', array_map(
            fn (string|int $t) => '/'.str_replace(['~', '/'], ['~0', '~1'], (string) $t),
            $tokens,
        ));
    }
}
