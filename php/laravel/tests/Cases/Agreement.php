<?php

namespace Tests\Cases;

use WebNubs\Laravel\Support\Pointer;

/**
 * The agreement rule of `spec/cases/README.md`: keep only the deepest reported pointers, which
 * must equal the case's as a set, and the names (check names or fault codes) at each must equal
 * the case's as a set.
 */
final class Agreement
{
    /**
     * @param  iterable<string>  $pointers
     * @return list<string>
     */
    public static function deepest(iterable $pointers): array
    {
        $all = array_values(array_unique([...$pointers]));

        return array_values(array_filter(
            $all,
            fn (string $p) => ! array_any($all, fn (string $q) => Pointer::isAncestor($p, $q)),
        ));
    }

    /**
     * A case's `errors` or `faults`, as pointer => names.
     *
     * @param  list<object>  $errors
     * @return array<string, list<string>>
     */
    public static function expected(array $errors): array
    {
        $out = [];
        foreach ($errors as $error) {
            $out[$error->pointer] ??= [];
            $name = $error->check ?? $error->code ?? null;
            if ($name !== null && ! in_array($name, $out[$error->pointer], true)) {
                $out[$error->pointer][] = $name;
            }
        }

        return $out;
    }

    /**
     * @param  array<string, list<string>>  $actual  pointer => names reported there
     * @param  array<string, list<string>>  $expected
     * @return string|null null on agreement, otherwise what differs
     */
    public static function check(array $actual, array $expected): ?string
    {
        $kept = self::deepest(array_map('strval', array_keys($actual)));
        foreach ($kept as $pointer) {
            if (! array_key_exists($pointer, $expected)) {
                return "reported at \"{$pointer}\", which the case does not expect";
            }
        }
        foreach ($expected as $pointer => $names) {
            $pointer = (string) $pointer;
            if (! in_array($pointer, $kept, true)) {
                return "the case expects an error at \"{$pointer}\", and none was reported there";
            }
            $got = array_values(array_unique($actual[$pointer]));
            sort($got);
            $want = $names;
            sort($want);
            if ($got !== $want) {
                return "at \"{$pointer}\" expected [".implode(', ', $want).'], got ['.implode(', ', $got).']';
            }
        }

        return null;
    }
}
