<?php

namespace WebNubs\Laravel\Validation;

/**
 * FORM-058: where a module keeps its slot ids, read once from its form schema at install, and the
 * slot ids a config holds, found from those patterns alone, so ENVELOPE-048 runs on every save
 * with no schema machinery. The PHP twin of @webnubs/form-schema's slot-fields.js; the shared
 * cases hold both to one answer.
 *
 * Order is form order: within an object, `x-grout.order` then key order; within an array, index
 * order. A config's slot ids are read in that same order, item by item.
 */
final class SlotFields
{
    /**
     * The slot fields of a form schema, in form order.
     *
     * @return list<array{pattern: string, accept?: list<string>, containers: bool}>
     */
    public static function of(mixed $formSchema): array
    {
        $found = [];
        $walk = function (mixed $schema, string $pattern, int $depth) use (&$walk, &$found): void {
            if (! is_array($schema) || array_is_list($schema) || $depth > 64) {
                return;
            }
            $annotation = $schema['x-grout'] ?? null;
            if (is_array($annotation) && ($annotation['field'] ?? null) === 'slot') {
                $field = ['pattern' => $pattern];
                if (isset($annotation['accept']) && is_array($annotation['accept'])) {
                    $field['accept'] = array_values($annotation['accept']);
                }
                $field['containers'] = ($annotation['containers'] ?? true) !== false;
                $found[] = $field;

                return;
            }
            foreach (self::orderedKeys($schema) as $key) {
                $walk($schema['properties'][$key], $pattern.'/'.self::escape($key), $depth + 1);
            }
            if (isset($schema['items']) && is_array($schema['items']) && ! array_is_list($schema['items'])) {
                $walk($schema['items'], $pattern.'/*', $depth + 1);
            }
        };
        $walk(self::plain($formSchema), '', 0);

        return $found;
    }

    /**
     * The slot ids a config holds at the given slot fields, in form order, skipping empty, absent
     * and non-string values.
     *
     * @param  list<array{pattern: string}>  $slotFields
     * @return list<array{slotId: string, pointer: string}>
     */
    public static function idsIn(mixed $config, array $slotFields): array
    {
        $paths = array_map(
            fn (array $field) => array_map(self::unescape(...), array_slice(explode('/', $field['pattern']), 1)),
            $slotFields,
        );
        $ids = [];
        $walk = function (mixed $value, int $depth, string $pointer, array $live) use (&$walk, &$ids): void {
            foreach ($live as $path) {
                if (count($path) === $depth) {
                    if (is_string($value) && $value !== '') {
                        $ids[] = ['slotId' => $value, 'pointer' => $pointer];
                    }

                    return;
                }
            }
            if (is_array($value)) {
                $next = array_values(array_filter($live, fn (array $path) => $path[$depth] === '*'));
                if ($next !== []) {
                    foreach ($value as $index => $item) {
                        $walk($item, $depth + 1, $pointer.'/'.$index, $next);
                    }
                }

                return;
            }
            if (! is_object($value)) {
                return;
            }
            $keys = [];
            foreach ($live as $path) {
                if ($path[$depth] !== '*' && ! in_array($path[$depth], $keys, true)) {
                    $keys[] = $path[$depth];
                }
            }
            foreach ($keys as $key) {
                if (! property_exists($value, $key)) {
                    continue;
                }
                $walk($value->{$key}, $depth + 1, $pointer.'/'.self::escape($key),
                    array_values(array_filter($live, fn (array $path) => $path[$depth] === $key)));
            }
        };
        // Object mode, so a JSON object keyed "0", "1"… stays an object and `*` matches arrays only,
        // as in JavaScript. An array-mode decoded config cannot tell those apart; it is re-read.
        $walk(self::objects($config), 0, '', $paths);

        return $ids;
    }

    /** @return list<string> */
    private static function orderedKeys(array $schema): array
    {
        $properties = $schema['properties'] ?? null;
        if (! is_array($properties) || ($properties !== [] && array_is_list($properties))) {
            return [];
        }
        $decorated = [];
        $index = 0;
        foreach ($properties as $key => $sub) {
            $order = is_array($sub) && is_array($sub['x-grout'] ?? null) ? ($sub['x-grout']['order'] ?? null) : null;
            $decorated[] = ['key' => (string) $key, 'index' => $index++, 'order' => self::orderOf($order)];
        }
        usort($decorated, fn ($a, $b) => $a['order'] === $b['order'] ? $a['index'] <=> $b['index'] : $a['order'] <=> $b['order']);

        return array_column($decorated, 'key');
    }

    /**
     * An `x-grout.order` as JavaScript reads it: an integer, including one written `10.0` (which
     * array-mode decoding keeps as a float); anything else sorts after every ordered field.
     */
    private static function orderOf(mixed $order): int
    {
        if (is_int($order)) {
            return $order;
        }
        if (is_float($order) && is_finite($order) && floor($order) === $order && abs($order) < PHP_INT_MAX) {
            return (int) $order;
        }

        return PHP_INT_MAX;
    }

    /** A decoded JSON value in object mode: JSON objects as stdClass, arrays as lists. */
    private static function objects(mixed $value): mixed
    {
        return is_array($value) ? json_decode(json_encode($value)) : $value;
    }

    /** Decoded JSON objects become arrays, so both decodings of one document walk the same. */
    private static function plain(mixed $value): mixed
    {
        return is_object($value) ? json_decode(json_encode($value), true) : $value;
    }

    private static function escape(string $token): string
    {
        return str_replace(['~', '/'], ['~0', '~1'], $token);
    }

    private static function unescape(string $token): string
    {
        return str_replace(['~1', '~0'], ['/', '~'], $token);
    }
}
