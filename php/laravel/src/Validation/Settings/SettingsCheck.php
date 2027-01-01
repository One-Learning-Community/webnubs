<?php

namespace WebNubs\Laravel\Validation\Settings;

use Closure;
use Opis\JsonSchema\Errors\ErrorFormatter;
use Opis\JsonSchema\Errors\ValidationError;
use Opis\JsonSchema\CompliantValidator;
use Throwable;
use WebNubs\Laravel\Support\Pointer;
use WebNubs\Laravel\Validation\Fields\AssetRefCheck;
use WebNubs\Laravel\Validation\Fields\MarkdownCheck;
use WebNubs\Laravel\Validation\Fields\UrlCheck;
use WebNubs\Laravel\Validation\Markdown\MarkdownTier;

/**
 * Whether a widget's settings value satisfies its form subschema: the JSON Schema 2020-12
 * keywords, the six formats of §8.1, and the protocol's own field checks (FORM-022 to FORM-025,
 * FORM-047, FORM-050). The verdict a browser running `@webnubs/content-validate` reaches on the
 * same value, as `spec/cases/settings/` defines it.
 *
 * Values and schemas are JSON decoded in object mode (`json_decode($text, false)`), so `{}` is a
 * `stdClass` and `[]` is a list. This never throws on any such value or schema, and never
 * changes the value: opis/json-schema runs in its standards-only mode (CompliantValidator), so
 * its own extensions (defaults written into the data, `$data`, filters, templates) are off, as
 * they are absent from the browser's validator.
 */
final class SettingsCheck
{
    public function check(mixed $value, object $schema, ?object $metadata = null): SettingsVerdict
    {
        $errors = [];

        // The validator recurses without end on a `$ref` that leads back to itself through `$ref`
        // alone, and on some builds that ends the whole process, not just this check.
        if (self::refLoops($schema, $schema)) {
            return new SettingsVerdict(false, [
                new SettingsError('', 'validator', null, 'This value could not be checked against the schema.'),
            ]);
        }

        try {
            $result = self::validator(PHP_INT_MAX)->validate($value, self::withoutAnnotations($schema));
            if ($result->error() !== null) {
                $formatter = new ErrorFormatter;
                foreach (self::leaves($result->error()) as $leaf) {
                    $pointer = '';
                    foreach ($leaf->data()->fullPath() as $token) {
                        $pointer = Pointer::append($pointer, $token);
                    }
                    $errors[] = new SettingsError($pointer, $leaf->keyword(), null, $formatter->formatErrorMessage($leaf));
                }
            }
        } catch (Throwable) {
            return new SettingsVerdict(false, [
                new SettingsError('', 'validator', null, 'This value could not be checked against the schema.'),
            ]);
        }

        foreach (FieldWalk::visit($schema, $value) as $place) {
            $error = $place['kind'] === 'format'
                ? new SettingsError($place['pointer'], 'format', null, "The schema declares the format \"{$place['name']}\", which no host enforces, so the constraint would not be enforced.")
                : $this->field($place['name'], $place['value'], $place['pointer'], $metadata);
            if ($error !== null) {
                $errors[] = $error;
            }
        }

        return new SettingsVerdict($errors === [], $errors);
    }

    /**
     * The JSON Schema half of the check, prepared once for many values: does a value satisfy this
     * schema. For `Explain`, which asks one rule about every item of a list.
     *
     * @return Closure(mixed): bool
     */
    public function prepare(object $schema): Closure
    {
        if (self::refLoops($schema, $schema)) {
            return fn (mixed $value) => false;
        }
        $validator = self::validator(1);
        $plain = self::withoutAnnotations($schema);

        // The validator keeps what it parsed of a schema object it has seen.
        return function (mixed $value) use ($validator, $plain, $schema): bool {
            try {
                return $validator->validate($value, $plain)->isValid()
                    && ! array_any(FieldWalk::visit($schema, $value), fn (array $place) => $place['kind'] === 'format');
            } catch (Throwable) {
                return false;
            }
        };
    }

    private static function validator(int $maxErrors): CompliantValidator
    {
        $validator = new CompliantValidator(max_errors: $maxErrors, stop_at_first_error: $maxErrors === 1);
        $validator->parser()->setOption('defaultDraft', '2020-12');
        $validator->parser()->setFormatResolver(new Formats);

        return $validator;
    }

    /** True when some `$ref` in the schema, followed through `$ref` alone, comes back to a subschema it has already passed. */
    private static function refLoops(object $root, mixed $node): bool
    {
        if (is_array($node)) {
            return array_any($node, fn ($child) => self::refLoops($root, $child));
        }
        if (! is_object($node)) {
            return false;
        }

        $seen = [];
        for ($at = $node; is_object($at); $at = FieldWalk::resolve($root, $at->{'$ref'} ?? null)) {
            if (isset($seen[spl_object_id($at)])) {
                return true;
            }
            $seen[spl_object_id($at)] = true;
        }

        return array_any(get_object_vars($node), fn ($child) => self::refLoops($root, $child));
    }

    private function field(string $field, mixed $value, string $pointer, ?object $metadata): ?SettingsError
    {
        if ($field === 'asset-ref') {
            $found = AssetRefCheck::check($value, $metadata);

            return $found === null ? null : new SettingsError($pointer.$found[0], $field, $field, $found[1]);
        }

        $why = match ($field) {
            'url' => UrlCheck::check($value),
            'markdown' => MarkdownCheck::check($value, MarkdownTier::Block),
            'markdown-inline' => MarkdownCheck::check($value, MarkdownTier::Inline),
            default => null,
        };

        return $why === null ? null : new SettingsError($pointer, $field, $field, $why);
    }

    /** @return list<ValidationError> the errors with no sub-errors: where each failure sits */
    private static function leaves(ValidationError $error): array
    {
        // A failed `contains` holds what was wrong with an item it tried. No one item has to match, so
        // the failure is the list's.
        $subs = $error->keyword() === 'contains' ? [] : $error->subErrors();
        if ($subs === []) {
            return [$error];
        }

        return array_merge(...array_map(self::leaves(...), $subs));
    }

    /** A deep copy with every `x-grout` and `$schema` removed: the library is handed plain 2020-12. */
    private static function withoutAnnotations(mixed $node): mixed
    {
        if (is_object($node)) {
            $copy = new \stdClass;
            foreach (get_object_vars($node) as $k => $v) {
                // `$schema` too: a form schema is judged as 2020-12 whatever it says (FORM-052).
                if ($k !== 'x-grout' && $k !== '$schema') {
                    $copy->{$k} = self::withoutAnnotations($v);
                }
            }

            return $copy;
        }
        if (is_array($node)) {
            return array_map(self::withoutAnnotations(...), $node);
        }

        return $node;
    }
}
