<?php

namespace WebNubs\Laravel\Validation\FormSchema;

/**
 * The keyword vocabulary of a form schema: PHP copies of `@webnubs/form-schema`'s
 * `src/vocabulary.js`. A test fails if they drift apart.
 */
final class Vocabulary
{
    /** Every JSON Schema 2020-12 keyword, plus this specification's two (FORM-045). */
    public const KNOWN_KEYWORDS = [
        '$schema', '$id', '$ref', '$anchor', '$dynamicRef', '$dynamicAnchor', '$vocabulary', '$comment', '$defs',
        'prefixItems', 'items', 'contains', 'additionalProperties', 'properties', 'patternProperties',
        'dependentSchemas', 'propertyNames', 'if', 'then', 'else', 'allOf', 'anyOf', 'oneOf', 'not',
        'unevaluatedItems', 'unevaluatedProperties', 'type', 'const', 'enum', 'multipleOf', 'maximum',
        'exclusiveMaximum', 'minimum', 'exclusiveMinimum', 'maxLength', 'minLength', 'pattern', 'maxItems',
        'minItems', 'uniqueItems', 'maxContains', 'minContains', 'maxProperties', 'minProperties', 'required',
        'dependentRequired', 'format', 'contentEncoding', 'contentMediaType', 'contentSchema', 'title',
        'description', 'default', 'deprecated', 'readOnly', 'writeOnly', 'examples', 'x-grout', 'configVersion',
    ];

    /** The keywords a form schema may not use anywhere, each with the requirement forbidding it. */
    public const FORBIDDEN_KEYWORDS = [
        '$dynamicRef' => 'FORM-019',
        '$dynamicAnchor' => 'FORM-019',
        'pattern' => 'FORM-041',
        'patternProperties' => 'FORM-041',
    ];

    public const FORBIDDEN_REASONS = [
        'FORM-019' => 'The render-time validator implements neither dynamic reference keyword: it does not resolve them '
            .'and does not error on them, so the subschema they point at is never applied. Express the reference with $ref.',
        'FORM-041' => 'A regular expression is a program, and this one would be compiled from the widget\'s string and run '
            .'against author input on every keystroke. Constrain a string with one of the six permitted format values, '
            .'or enforce the constraint in the widget\'s own code.',
    ];

    /** Where a subschema sits: under each member of a map, each item of an array, or the value itself. */
    public const SUBSCHEMA_POSITIONS = [
        'map' => ['properties', 'patternProperties', 'dependentSchemas', '$defs'],
        'array' => ['prefixItems', 'allOf', 'anyOf', 'oneOf'],
        'single' => [
            'items', 'contains', 'additionalProperties', 'propertyNames', 'if', 'then', 'else', 'not',
            'unevaluatedItems', 'unevaluatedProperties', 'contentSchema',
        ],
    ];

    /** The rules `x-grout.messages` may name (FORM-065). `contains` speaks for `minContains` and `maxContains`. */
    public const MESSAGE_RULES = [
        'minLength', 'maxLength', 'format', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum',
        'multipleOf', 'enum', 'const', 'minItems', 'maxItems', 'uniqueItems', 'contains', 'minProperties',
        'maxProperties', 'not', 'anyOf', 'oneOf',
    ];
}
