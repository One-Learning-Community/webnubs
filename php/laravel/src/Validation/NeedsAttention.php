<?php

namespace WebNubs\Laravel\Validation;

use WebNubs\Laravel\Support\Pointer;

/**
 * The fields needing attention (MIGRATE-038): every required field with no default that has no
 * value, derived from the config and the form schema, in the order the form presents them. A
 * host refuses to publish while any remain (MIGRATE-044). The walk descends into `group` and
 * `repeat` fields the config holds, following same-document `$ref`, so a recursive schema is
 * walked to the depth the config reaches. Total: any input gives a list.
 *
 * The port of `deriveNeedsAttention` in `@webnubs/studio-editor`'s `src/needs-attention.js`.
 */
final class NeedsAttention
{
    public const FIELD_TYPES = [
        'string', 'text', 'markdown', 'markdown-inline', 'number', 'boolean',
        'enum', 'url', 'asset-ref', 'group', 'repeat', 'custom', 'slot',
    ];

    /** @return list<NeedsAttentionEntry> */
    public function derive(mixed $config, mixed $formSchema): array
    {
        $root = self::resolve($formSchema, $formSchema);
        if ($root === null) {
            return [];
        }
        $found = [];
        $onPath = is_object($config) ? [spl_object_id($config) => true] : [];
        self::walk($root, $config, '', $formSchema, null, null, $found, $onPath);

        return $found;
    }

    /**
     * @param  list<NeedsAttentionEntry>  $found
     * @param  array<int, true>  $onPath  the config objects between the root and here
     */
    private static function walk(object $schema, mixed $value, string $pointer, mixed $root, ?string $itemPointer, ?int $itemIndex, array &$found, array &$onPath): void
    {
        foreach (self::orderedFields($schema) as [$key, $subschema, $required]) {
            $childPointer = Pointer::append($pointer, $key);
            $child = self::resolve($subschema, $root);
            $present = is_object($value) && property_exists($value, $key);
            $stored = $present ? $value->{$key} : null;

            if ($required && ! ($child !== null && property_exists($child, 'default')) && ! $present) {
                $found[] = new NeedsAttentionEntry($childPointer, self::labelKey($child), self::field($child), $itemPointer, $itemIndex);
            }
            if (! $present || $child === null) {
                continue;
            }

            $field = self::field($child);
            if (($field === 'group' || $field === 'asset-ref') && is_object($stored) && ! isset($onPath[spl_object_id($stored)])) {
                $onPath[spl_object_id($stored)] = true;
                self::walk($child, $stored, $childPointer, $root, $itemPointer, $itemIndex, $found, $onPath);
                unset($onPath[spl_object_id($stored)]);

                continue;
            }
            if ($field === 'repeat' && is_array($stored) && array_is_list($stored)) {
                self::walkItems($child, $stored, $childPointer, $root, $found, $onPath);
            }
        }
    }

    /**
     * @param  list<mixed>  $items
     * @param  list<NeedsAttentionEntry>  $found
     * @param  array<int, true>  $onPath
     */
    private static function walkItems(object $schema, array $items, string $pointer, mixed $root, array &$found, array &$onPath): void
    {
        $prefix = property_exists($schema, 'prefixItems') ? $schema->prefixItems : null;
        $rest = property_exists($schema, 'items') ? $schema->items : null;
        foreach ($items as $index => $stored) {
            $positional = is_array($prefix) && $index < count($prefix) ? $prefix[$index] : $rest;
            $resolved = self::resolve($positional, $root);
            if ($resolved === null) {
                continue;
            }
            if (is_object($stored) && isset($onPath[spl_object_id($stored)])) {
                continue;
            }
            if (is_object($stored)) {
                $onPath[spl_object_id($stored)] = true;
            }
            $itemPointer = Pointer::append($pointer, $index);
            self::walk($resolved, $stored, $itemPointer, $root, $itemPointer, $index, $found, $onPath);
            if (is_object($stored)) {
                unset($onPath[spl_object_id($stored)]);
            }
        }
    }

    /**
     * A subschema's own `properties`, ordered by `x-grout.order` (integers first, ascending),
     * then by declaration, each with whether `required` names it.
     *
     * @return list<array{string, mixed, bool}>
     */
    private static function orderedFields(object $schema): array
    {
        $properties = property_exists($schema, 'properties') ? $schema->properties : null;
        if (! is_object($properties)) {
            return [];
        }
        $required = property_exists($schema, 'required') && is_array($schema->required)
            ? array_filter($schema->required, 'is_string') : [];

        $rows = [];
        $i = 0;
        foreach (get_object_vars($properties) as $key => $sub) {
            $annotation = is_object($sub) && property_exists($sub, 'x-grout') ? $sub->{'x-grout'} : null;
            $order = is_object($annotation) && property_exists($annotation, 'order') ? $annotation->order : null;
            $isInteger = is_int($order) || (is_float($order) && floor($order) === $order && is_finite($order));
            $rows[] = [(string) $key, $sub, in_array((string) $key, $required, true), $i++, $isInteger ? (float) $order : INF];
        }
        usort($rows, fn ($a, $b) => $a[4] === $b[4] ? $a[3] <=> $b[3] : $a[4] <=> $b[4]);

        return array_map(fn ($r) => [$r[0], $r[1], $r[2]], $rows);
    }

    /** Follow a chain of same-document `$ref`s to a subschema; null if it is not one, or loops. */
    private static function resolve(mixed $subschema, mixed $root): ?object
    {
        if (! is_object($subschema)) {
            return null;
        }
        $seen = [];
        $current = $subschema;
        while (true) {
            $ref = property_exists($current, '$ref') ? $current->{'$ref'} : null;
            if (! is_string($ref)) {
                return $current;
            }
            $seen[spl_object_id($current)] = true;
            if ($ref !== '#' && ! str_starts_with($ref, '#/')) {
                return null;
            }
            $target = $root;
            foreach ($ref === '#' ? [] : explode('/', substr($ref, 2)) as $token) {
                $token = str_replace(['~1', '~0'], ['/', '~'], rawurldecode($token));
                $target = match (true) {
                    is_object($target) => property_exists($target, $token) ? $target->{$token} : null,
                    is_array($target) && array_is_list($target) && ctype_digit($token) => $target[(int) $token] ?? null,
                    default => null,
                };
            }
            if (! is_object($target) || isset($seen[spl_object_id($target)])) {
                return null;
            }
            $current = $target;
        }
    }

    private static function field(?object $schema): ?string
    {
        $annotation = $schema !== null && property_exists($schema, 'x-grout') ? $schema->{'x-grout'} : null;
        $field = is_object($annotation) && property_exists($annotation, 'field') ? $annotation->field : null;

        return is_string($field) && in_array($field, self::FIELD_TYPES, true) ? $field : null;
    }

    private static function labelKey(?object $schema): ?string
    {
        $annotation = $schema !== null && property_exists($schema, 'x-grout') ? $schema->{'x-grout'} : null;
        $label = is_object($annotation) && property_exists($annotation, 'label') ? $annotation->label : null;

        return is_string($label) ? $label : null;
    }
}
