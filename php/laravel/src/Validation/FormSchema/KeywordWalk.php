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

        $walk = function (mixed $schema, string $pointer) use (&$walk, &$problems, &$seen, &$subschemaAt, &$refs): void {
            if (! is_object($schema) || isset($seen[spl_object_id($schema)])) {
                return;
            }
            $seen[spl_object_id($schema)] = true;
            $subschemaAt[$pointer] = true;
            array_push($problems, ...self::noEffect($schema, $pointer));

            foreach (get_object_vars($schema) as $key => $value) {
                $key = (string) $key;
                $at = Pointer::append($pointer, $key);
                if ($key === '$ref') {
                    $refs[] = [$at, $value];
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

        foreach ($refs as [$at, $ref]) {
            if (! self::landsOnSubschema($ref, $subschemaAt)) {
                $problems[] = new FormSchemaProblem('FORM-048', $at, 'This $ref ('.json_encode($ref, JSON_UNESCAPED_SLASHES).') does not '
                    .'point at a subschema of this document (FORM-048). A form schema may refer only to its own root or, by a JSON '
                    .'Pointer, to a place where a subschema sits.');
            }
        }

        return $problems;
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
