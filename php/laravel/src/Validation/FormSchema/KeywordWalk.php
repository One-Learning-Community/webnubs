<?php

namespace WebNubs\Laravel\Validation\FormSchema;

use WebNubs\Laravel\Support\Pointer;

/**
 * The install gate's walk over every place a subschema can sit (and only those, so a field
 * named `pattern` or a `$dynamicRef` key inside a `default` value is data, not a keyword):
 *
 * - FORM-019, FORM-041: a forbidden keyword, at the keyword;
 * - FORM-045: a keyword neither JSON Schema 2020-12 nor this specification defines, at the keyword;
 * - FORM-048: `$anchor`, and a `$ref` that is not a same-document pointer to a subschema;
 * - FORM-051: a keyword with no effect where it sits, or one no value can satisfy.
 *
 * The port of `findKeywordProblems` in `@webnubs/form-schema`'s `src/verify.js`.
 */
final class KeywordWalk
{
    /** @return list<FormSchemaProblem> */
    public static function problems(object $document): array
    {
        $problems = [];
        $seen = [];
        $subschemaAt = [];
        $refs = [];
        $objects = [];

        $walk = function (mixed $schema, string $pointer) use (&$walk, &$problems, &$seen, &$subschemaAt, &$refs, &$objects): void {
            if (! is_object($schema) || isset($seen[spl_object_id($schema)])) {
                return;
            }
            $seen[spl_object_id($schema)] = true;
            $subschemaAt[$pointer] = true;
            $objects[$pointer] = $schema;
            array_push($problems, ...self::noEffect($schema, $pointer));
            array_push($problems, ...self::fieldShape($schema, $pointer));

            foreach (get_object_vars($schema) as $key => $value) {
                $key = (string) $key;
                $at = Pointer::append($pointer, $key);
                if ($key === '$ref') {
                    $refs[] = [$at, $value, $pointer];
                }
                if ($key === '$schema' && $value !== self::DIALECT) {
                    $problems[] = new FormSchemaProblem('FORM-052', $at, '$schema names '.json_encode($value, JSON_UNESCAPED_SLASHES)
                        .', but a form schema is JSON Schema 2020-12 throughout (FORM-052). Write "'.self::DIALECT.'", or leave $schema out.');
                }
                if ($key === '$anchor') {
                    $problems[] = new FormSchemaProblem('FORM-048', $at, '$anchor is not permitted in a form schema (FORM-048). '
                        .'A $ref may name a subschema only by a JSON Pointer, so an anchor has nothing to do.');
                }
                if (isset(Vocabulary::FORBIDDEN_KEYWORDS[$key])) {
                    $rule = Vocabulary::FORBIDDEN_KEYWORDS[$key];
                    $problems[] = new FormSchemaProblem($rule, $at, "{$key} is not permitted in a form schema ({$rule}). ".Vocabulary::FORBIDDEN_REASONS[$rule]);
                } elseif (! in_array($key, Vocabulary::KNOWN_KEYWORDS, true)) {
                    $problems[] = new FormSchemaProblem('FORM-045', $at, "{$key} is not a JSON Schema 2020-12 keyword or one this "
                        .'specification defines (FORM-045). A validator skips a keyword it does not know, so whatever it was meant '
                        .'to constrain would be enforced nowhere. Check the spelling, or remove it.');
                }

                if (in_array($key, Vocabulary::SUBSCHEMA_POSITIONS['map'], true)) {
                    if (is_object($value)) {
                        foreach (get_object_vars($value) as $name => $child) {
                            $walk($child, Pointer::append($at, (string) $name));
                        }
                    }
                } elseif (in_array($key, Vocabulary::SUBSCHEMA_POSITIONS['array'], true)) {
                    if (is_array($value)) {
                        foreach ($value as $i => $child) {
                            $walk($child, Pointer::append($at, $i));
                        }
                    }
                } elseif (in_array($key, Vocabulary::SUBSCHEMA_POSITIONS['single'], true)) {
                    $walk($value, $at);
                }
            }
        };
        $walk($document, '');
        array_push($problems, ...self::requiredBoolean($objects));

        // FORM-058: slot fields are recorded where properties and items reach them, so a $ref that
        // lands on one, or on a subschema holding one, would show a slot field no host records.
        $slotsAt = [];
        foreach ($objects as $pointer => $schema) {
            $annotation = $schema->{'x-grout'} ?? null;
            if (is_object($annotation) && ($annotation->field ?? null) === 'slot') {
                $slotsAt[] = (string) $pointer;
            }
        }
        foreach ($refs as [$at, $ref, $holder]) {
            if (self::landsOnSubschema($ref, $subschemaAt)) {
                $target = rawurldecode(substr($ref, 1));
                foreach ($slotsAt as $slot) {
                    if ($target === '' || $slot === $target || str_starts_with($slot, $target.'/')) {
                        $problems[] = new FormSchemaProblem('FORM-058', $at, 'This $ref ('.json_encode($ref, JSON_UNESCAPED_SLASHES).') reaches a '
                            .'slot field (FORM-058). A slot field is recorded at install only where properties and items reach it, so one '
                            .'reached through a $ref would never be recorded, and content using it could not be saved. Write the slot '
                            .'field out where it is used.');
                        break;
                    }
                }
            }
            if (self::landsOnSubschema($ref, $subschemaAt)) {
                if (self::loopsBack($holder, $objects)) {
                    $problems[] = new FormSchemaProblem('FORM-048', $at, 'This $ref ('.json_encode($ref, JSON_UNESCAPED_SLASHES).'), followed '
                        .'through $ref alone, comes back to the subschema that holds it (FORM-048).');
                }

                continue;
            }
            if (! self::landsOnSubschema($ref, $subschemaAt)) {
                $problems[] = new FormSchemaProblem('FORM-048', $at, 'This $ref ('.json_encode($ref, JSON_UNESCAPED_SLASHES).') does not '
                    .'point at a subschema of this document (FORM-048). A form schema may refer only to its own root or, by a JSON '
                    .'Pointer, to a place where a subschema sits.');
            }
        }

        return $problems;
    }

    /** The one dialect a form schema is written in (FORM-005, FORM-052). */
    public const DIALECT = 'https://json-schema.org/draft/2020-12/schema';

    /**
     * FORM-060: a property that is required, drawn as a checkbox (`x-grout.field` is `boolean`) and carries
     * no `default` cannot be drawn honestly, because a checkbox shows "no" for a value that is unset. Reported at the property.
     * Field and `default` are read through `$ref`, and a `default` of false is a default (the key
     * being present, never its truthiness). The port of `requiredBooleanProblems` in verify.js.
     *
     * @param  array<string, object>  $objects  every subschema the walk reached, by pointer
     * @return list<FormSchemaProblem>
     */
    private static function requiredBoolean(array $objects): array
    {
        $out = [];
        foreach ($objects as $pointer => $schema) {
            $required = $schema->required ?? null;
            $properties = $schema->properties ?? null;
            if (! is_array($required) || ! is_object($properties)) {
                continue;
            }
            foreach ($required as $name) {
                if (! is_string($name) || ! property_exists($properties, $name)) {
                    continue;
                }
                $at = Pointer::append(Pointer::append((string) $pointer, 'properties'), $name);
                $chain = [];
                $step = $objects[$at] ?? null;
                while (is_object($step) && ! in_array($step, $chain, true)) {
                    $chain[] = $step;
                    $target = self::target($step->{'$ref'} ?? null);
                    $step = $target === null ? null : ($objects[$target] ?? null);
                }
                $isCheckbox = false;
                $hasDefault = false;
                foreach ($chain as $link) {
                    $annotation = $link->{'x-grout'} ?? null;
                    if (is_object($annotation) && ($annotation->field ?? null) === 'boolean') {
                        $isCheckbox = true;
                    }
                    if (property_exists($link, 'default')) {
                        $hasDefault = true;
                    }
                }
                if ($isCheckbox && ! $hasDefault) {
                    $out[] = new FormSchemaProblem('FORM-060', $at, '"'.$name.'" is a required checkbox (field "boolean") with no default (FORM-060). A checkbox '
                        .'cannot show that nothing is chosen: an author who leaves it alone sees "no" while the value is unset, and the save '
                        .'is refused as required. Give it a "default", or, if the author must decide and no answer is neutral, make it an '
                        .'"enum" of two values with no default.');
                }
            }
        }

        return $out;
    }

    /** The pointer a same-document `$ref` names, or null. */
    private static function target(mixed $ref): ?string
    {
        if (! is_string($ref) || ! str_starts_with($ref, '#')) {
            return null;
        }
        $fragment = substr($ref, 1);
        if (preg_match('/%(?![0-9A-Fa-f]{2})/', $fragment) === 1) {
            return null;
        }
        $fragment = rawurldecode($fragment);

        return mb_check_encoding($fragment, 'UTF-8') ? $fragment : null;
    }

    /**
     * Whether following `$ref` from the subschema at `$holder`, through each target's own `$ref`,
     * comes back to `$holder` (FORM-048). A recursive group descends through `properties` or
     * `items` between references, which this does not follow, so it is not a loop.
     *
     * @param  array<string, object>  $objects
     */
    private static function loopsBack(string $holder, array $objects): bool
    {
        $seen = [];
        $current = $holder;
        while (true) {
            $schema = $objects[$current] ?? null;
            $next = $schema !== null && property_exists($schema, '$ref') ? self::target($schema->{'$ref'}) : null;
            if ($next === null || ! array_key_exists($next, $objects)) {
                return false;
            }
            if ($next === $holder) {
                return true;
            }
            if (isset($seen[$next])) {
                return false;
            }
            $seen[$next] = true;
            $current = $next;
        }
    }

    /** @param array<string, true> $subschemaAt */
    private static function landsOnSubschema(mixed $ref, array $subschemaAt): bool
    {
        if (! is_string($ref) || ! str_starts_with($ref, '#')) {
            return false;
        }
        $fragment = substr($ref, 1);
        if (preg_match('/%(?![0-9A-Fa-f]{2})/', $fragment) === 1) {
            return false;
        }
        $fragment = rawurldecode($fragment);
        if (! mb_check_encoding($fragment, 'UTF-8')) {
            return false;
        }

        return $fragment === '' || isset($subschemaAt[$fragment]);
    }

    /**
     * FORM-056 and FORM-059: what the annotation says that the meta-schema cannot see, because it
     * needs the subschema around the annotation. A slot field holds a slot id, so it is a string; a
     * repeat sorted by a property must have that property on its item.
     *
     * @return list<FormSchemaProblem>
     */
    private static function fieldShape(object $schema, string $pointer): array
    {
        $annotation = $schema->{'x-grout'} ?? null;
        if (! is_object($annotation)) {
            return [];
        }
        $out = [];
        array_push($out, ...self::messages($schema, $annotation, $pointer));
        $field = $annotation->field ?? null;
        if ($field === 'slot' && ! self::recordedAt($pointer)) {
            $out[] = new FormSchemaProblem('FORM-058', Pointer::append(Pointer::append($pointer, 'x-grout'), 'field'),
                'A slot field must be reached from the root through properties and items alone, under property names that are '
                .'not array indexes like "0", where a host records it at install (FORM-058). One inside $defs, an allOf or any '
                .'other applicator is never recorded, so content using it could not be saved. Move it into properties or items, '
                .'and rename any numeric property on the way.');
        }
        if ($field === 'slot' && ($schema->type ?? null) !== 'string') {
            $out[] = new FormSchemaProblem('FORM-056', Pointer::append($pointer, 'type'),
                'A slot field holds the id of a slot, so its type must be "string" (FORM-056).');
        }
        if ($field === 'asset-ref') {
            array_push($out, ...AssetShape::problems($schema, $pointer));
        }
        $sortBy = $annotation->sortBy ?? null;
        if ($field === 'repeat' && is_string($sortBy)) {
            $properties = is_object($schema->items ?? null) ? ($schema->items->properties ?? null) : null;
            if (! is_object($properties) || ! property_exists($properties, $sortBy)) {
                $out[] = new FormSchemaProblem('FORM-059', Pointer::append(Pointer::append($pointer, 'x-grout'), 'sortBy'),
                    'x-grout.sortBy names '.json_encode($sortBy).", which is not a property of this repeat's item (FORM-059).");
            }
        }

        return $out;
    }

    /**
     * Whether a subschema pointer is one SlotFields walks to: `properties/<key>` and `items` steps
     * from the root, nothing else (FORM-058). A key named like an array index is refused too:
     * JavaScript lists it before every other key, this host in the order written, so the two would
     * read slot ids in different orders.
     */
    private static function recordedAt(string $pointer): bool
    {
        return self::onFieldPath($pointer, fn (string $name) => preg_match('/\A(0|[1-9][0-9]*)\z/', $name) !== 1);
    }

    /**
     * Whether a subschema pointer is reached through `properties` and `items` alone.
     *
     * @param  (callable(string): bool)|null  $allowed  the property names that count; null for any
     */
    private static function onFieldPath(string $pointer, ?callable $allowed = null): bool
    {
        $tokens = array_slice(explode('/', $pointer), 1);
        for ($i = 0; $i < count($tokens);) {
            if ($tokens[$i] === 'properties' && $i + 1 < count($tokens) && ($allowed === null || $allowed($tokens[$i + 1]))) {
                $i += 2;
            } elseif ($tokens[$i] === 'items') {
                $i += 1;
            } else {
                return false;
            }
        }

        return true;
    }

    /**
     * FORM-065 and FORM-066: what the annotation's shape cannot say about `messages`. The port of
     * `messageProblems` in verify.js.
     *
     * @return list<FormSchemaProblem>
     */
    private static function messages(object $schema, object $annotation, string $pointer): array
    {
        if (! property_exists($annotation, 'messages')) {
            return [];
        }
        $at = Pointer::append($pointer, 'x-grout');
        if ($pointer === '') {
            return [new FormSchemaProblem('FORM-065', Pointer::append($at, 'messages'), "A form schema's root x-grout may not carry messages "
                .'(FORM-065). Put the sentence on the subschema that holds the rule.')];
        }
        $out = [];
        $drawn = preg_match('~/properties/[^/]*\z~', $pointer) === 1 && self::onFieldPath($pointer);
        if ($drawn && count(get_object_vars($annotation)) === 1) {
            $out[] = new FormSchemaProblem('FORM-008', $at, 'This property is drawn as a field, so its x-grout needs a label and a field '
                .'beside messages (FORM-008, FORM-010).');
        }
        if (! is_object($annotation->messages)) {
            return $out;
        }
        foreach (array_keys(get_object_vars($annotation->messages)) as $rule) {
            if (! in_array($rule, Vocabulary::MESSAGE_RULES, true) || property_exists($schema, $rule)) {
                continue;
            }
            $out[] = new FormSchemaProblem('FORM-066', Pointer::append(Pointer::append($at, 'messages'), $rule),
                "x-grout.messages has a sentence for \"{$rule}\", and this subschema has no \"{$rule}\" (FORM-066). It would never be "
                .'shown. Put it on the subschema that has the rule.');
        }

        return $out;
    }

    /** @return list<FormSchemaProblem> FORM-051 */
    private static function noEffect(object $schema, string $pointer): array
    {
        $has = fn (string $k) => property_exists($schema, $k);
        $out = [];
        $refuse = function (string $key, string $why) use (&$out, $pointer): void {
            $out[] = new FormSchemaProblem('FORM-051', Pointer::append($pointer, $key), "{$why} (FORM-051). Remove it, or add what it needs.");
        };

        if ($has('if') && ! $has('then') && ! $has('else')) {
            $refuse('if', '"if" with neither "then" nor "else" has no effect');
        }
        foreach (['then', 'else'] as $key) {
            if ($has($key) && ! $has('if')) {
                $refuse($key, "\"{$key}\" without \"if\" has no effect");
            }
        }
        foreach (['minContains', 'maxContains'] as $key) {
            if ($has($key) && ! $has('contains')) {
                $refuse($key, "\"{$key}\" without \"contains\" has no effect");
            }
        }
        $min = $has('minContains') ? $schema->minContains : null;
        $max = $has('maxContains') ? $schema->maxContains : null;
        if ($has('contains') && ($min === 0 || $min === 0.0) && ! $has('maxContains')) {
            $refuse('minContains', '"minContains": 0 with no "maxContains" makes "contains" have no effect');
        }
        if ($has('contains') && (is_int($min) || is_float($min)) && (is_int($max) || is_float($max)) && $min > $max) {
            $refuse('minContains', '"minContains" greater than "maxContains" is a rule no value can satisfy');
        }
        if ($has('enum') && $schema->enum === []) {
            $refuse('enum', 'An empty "enum" is a rule no value can satisfy');
        }

        return $out;
    }
}
