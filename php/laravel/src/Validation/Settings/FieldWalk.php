<?php

namespace WebNubs\Laravel\Validation\Settings;

use WebNubs\Laravel\Support\Pointer;

/**
 * The places in a value where the form draws a field (FORM-050): through `properties`, `items`
 * and `prefixItems`, following a same-document `$ref`, and nowhere inside the applicators. At
 * each, it reports the protocol field (`x-grout.field` of `url`, `asset-ref`, `markdown` or
 * `markdown-inline`) and any `format` outside the six (reported at render rather than skipped).
 *
 * The port of `walk`/`descend` in `@webnubs/content-validate`'s `src/constraints/index.js`. A
 * cycle is the same subschema reached again at the same location in the value, so a recursive
 * group is followed once per level of a finite value and a `$ref` loop stops.
 */
final class FieldWalk
{
    public const FIELDS = ['url', 'asset-ref', 'markdown', 'markdown-inline'];

    /**
     * @return list<array{pointer: string, kind: 'field'|'format', name: string, value: mixed}>
     */
    public static function visit(object $root, mixed $value): array
    {
        $out = [];
        self::walk($root, $root, $value, '', $out, []);

        return $out;
    }

    /**
     * @param  list<array{pointer: string, kind: string, name: string, value: mixed}>  $out
     * @param  array<string, true>  $onPath  "objectId pointer" keys of the subschemas on this path
     */
    private static function walk(object $root, mixed $schema, mixed $value, string $pointer, array &$out, array $onPath): void
    {
        if (! is_object($schema)) {
            return;
        }

        $key = spl_object_id($schema).' '.$pointer;
        if (isset($onPath[$key])) {
            return;
        }
        $onPath[$key] = true;

        $format = self::own($schema, 'format');
        if (is_string($format) && ! in_array($format, Formats::NAMES, true)) {
            $out[] = ['pointer' => $pointer, 'kind' => 'format', 'name' => $format, 'value' => $value];
        }

        $field = self::own(self::own($schema, 'x-grout'), 'field');
        if (is_string($field) && in_array($field, self::FIELDS, true)) {
            $out[] = ['pointer' => $pointer, 'kind' => 'field', 'name' => $field, 'value' => $value];
        }

        self::descend($root, $schema, $value, $pointer, $out, $onPath);

        $target = self::resolve($root, self::own($schema, '$ref'));
        if ($target !== null) {
            self::walk($root, $target, $value, $pointer, $out, $onPath);
        }
    }

    /**
     * @param  list<array{pointer: string, kind: string, name: string, value: mixed}>  $out
     * @param  array<string, true>  $onPath
     */
    private static function descend(object $root, object $schema, mixed $value, string $pointer, array &$out, array $onPath): void
    {
        $properties = self::own($schema, 'properties');
        if (is_object($properties) && is_object($value)) {
            foreach (get_object_vars($properties) as $name => $sub) {
                if (property_exists($value, (string) $name)) {
                    self::walk($root, $sub, $value->{$name}, Pointer::append($pointer, (string) $name), $out, $onPath);
                }
            }
        }

        if (! is_array($value) || ! array_is_list($value)) {
            return;
        }

        $prefix = self::own($schema, 'prefixItems');
        $start = 0;
        if (is_array($prefix)) {
            foreach ($prefix as $i => $sub) {
                if ($i >= count($value)) {
                    break;
                }
                self::walk($root, $sub, $value[$i], Pointer::append($pointer, $i), $out, $onPath);
            }
            $start = count($prefix);
        }

        $items = self::own($schema, 'items');
        if (is_object($items)) {
            for ($i = $start; $i < count($value); $i++) {
                self::walk($root, $items, $value[$i], Pointer::append($pointer, $i), $out, $onPath);
            }
        }
    }

    /** A same-document `$ref` (`#` or `#/…`) resolved against the root, or null. */
    public static function resolve(object $root, mixed $ref): ?object
    {
        if (! is_string($ref) || ! str_starts_with($ref, '#')) {
            return null;
        }
        $pointer = rawurldecode(substr($ref, 1));
        if ($pointer !== '' && ! str_starts_with($pointer, '/')) {
            return null;
        }
        $current = $root;
        foreach (Pointer::tokens($pointer) as $token) {
            $current = self::own($current, $token);
            if ($current === null) {
                return null;
            }
        }

        return is_object($current) ? $current : null;
    }

    /** A member of a JSON object, or null; never reaches anything but the object's own data. */
    private static function own(mixed $source, string $key): mixed
    {
        if (is_object($source)) {
            return property_exists($source, $key) ? $source->{$key} : null;
        }
        if (is_array($source) && array_is_list($source) && ctype_digit($key) && array_key_exists((int) $key, $source)) {
            return $source[(int) $key];
        }

        return null;
    }
}
