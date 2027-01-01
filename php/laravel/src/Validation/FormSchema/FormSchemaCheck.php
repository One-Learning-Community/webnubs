<?php

namespace WebNubs\Laravel\Validation\FormSchema;

use JsonException;
use Opis\JsonSchema\Errors\ErrorFormatter;
use Opis\JsonSchema\Errors\ValidationError;
use Opis\JsonSchema\CompliantValidator;
use Opis\JsonSchema\Validator;
use Throwable;
use WebNubs\Laravel\Support\Pointer;

/**
 * Whether a host may install a widget's `form-schema.json`: the verdict
 * `spec/cases/form-schema/` defines. The stages, in order:
 *
 * 1. the bytes are JSON, and an object (FORM-005);
 * 2. the keyword walk (KeywordWalk: FORM-019, FORM-041, FORM-045, FORM-048, FORM-051, FORM-060);
 * 3. the Grout meta-schema: the version stamp (FORM-004), the six formats (FORM-020) and the
 *    `x-grout` vocabulary (FORM-006);
 * 4. the JSON Schema 2020-12 meta-schema (FORM-005, FORM-051).
 *
 * Every problem names the location FORM-046 asks for. Never throws.
 */
final class FormSchemaCheck
{
    private const GROUT_META = 'urn:grout:schemas:form-schema.meta';

    private const DRAFT_2020_12 = 'https://json-schema.org/draft/2020-12/schema';

    public function check(string $bytes): FormSchemaVerdict
    {
        try {
            $document = json_decode($bytes, false, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            return self::refused([new FormSchemaProblem('FORM-005', '', "A form-schema.json must be JSON: {$e->getMessage()}.")]);
        }
        if (! is_object($document)) {
            return self::refused([new FormSchemaProblem('FORM-005', '', 'A form-schema.json document must be a JSON object.')]);
        }

        $problems = KeywordWalk::problems($document);

        try {
            foreach (self::leaves($this->validator()->validate($document, self::GROUT_META)->error()) as [$pointer, $error, $message]) {
                $accept = self::acceptFault($document, $pointer);
                $problems[] = $accept === null
                    ? new FormSchemaProblem(self::groutRule($pointer, $error), $pointer, $message)
                    : new FormSchemaProblem('FORM-053', $pointer, $accept);
            }
            foreach (self::leaves($this->validator()->validate($document, self::DRAFT_2020_12)->error()) as [$pointer, , $message]) {
                $problems[] = new FormSchemaProblem('FORM-005', $pointer, "This is not valid JSON Schema 2020-12 (FORM-005): {$message}");
            }
        } catch (Throwable $e) {
            $problems[] = new FormSchemaProblem('FORM-005', '', "The document could not be checked against the meta-schemas: {$e->getMessage()}");
        }

        if ($problems !== []) {
            return self::refused($problems);
        }

        return new FormSchemaVerdict(true, (int) $document->configVersion, []);
    }

    /** @param list<FormSchemaProblem> $problems */
    private static function refused(array $problems): FormSchemaVerdict
    {
        return new FormSchemaVerdict(false, null, $problems);
    }

    private ?Validator $validator = null;

    private function validator(): Validator
    {
        if ($this->validator !== null) {
            return $this->validator;
        }

        $validator = new CompliantValidator(max_errors: PHP_INT_MAX, stop_at_first_error: false);
        $validator->parser()->setOption('defaultDraft', '2020-12');
        // The 2020-12 meta-schema's `format` annotations ($ref's uri-reference and the rest) are
        // not asserted, as the reference gate does not assert them: a pointer naming `a b` or
        // `é` is read after percent-decoding (FORM-048).
        $validator->parser()->setOption('allowFormats', false);
        $resolver = $validator->resolver();
        $dir = dirname(__DIR__, 3).'/resources/schemas';
        $resolver->registerFile(self::GROUT_META, "{$dir}/form-schema.meta.schema.json");
        $resolver->registerFile('urn:grout:schemas:x-grout', "{$dir}/x-grout.schema.json");
        $resolver->registerFile('urn:grout:schemas:x-grout-root', "{$dir}/x-grout-root.schema.json");
        $resolver->registerFile('urn:grout:schemas:x-grout-messages', "{$dir}/x-grout-messages.schema.json");
        $resolver->registerFile(self::DRAFT_2020_12, "{$dir}/json-schema-2020-12/schema.json");
        foreach (glob("{$dir}/json-schema-2020-12/meta/*.json") ?: [] as $file) {
            $resolver->registerFile('https://json-schema.org/draft/2020-12/meta/'.basename($file, '.json'), $file);
        }

        return $this->validator = $validator;
    }

    /**
     * The errors with no sub-errors, each with its pointer into the document.
     *
     * @return list<array{string, ValidationError, string}>
     */
    private static function leaves(?ValidationError $error): array
    {
        if ($error === null) {
            return [];
        }
        if ($error->subErrors() !== []) {
            return array_merge(...array_map(self::leaves(...), $error->subErrors()));
        }
        $pointer = '';
        foreach ($error->data()->fullPath() as $token) {
            $pointer = Pointer::append($pointer, $token);
        }

        return [[$pointer, $error, (new ErrorFormatter)->formatErrorMessage($error)]];
    }

    /**
     * What to say when the failure is `x-grout.accept` (FORM-053): a bare "must NOT be valid" does not
     * tell an admin which member is wrong or where it may appear. Null for any other failure.
     */
    private static function acceptFault(object $document, string $pointer): ?string
    {
        $tokens = Pointer::tokens($pointer);
        $at = array_keys($tokens, 'x-grout', true);
        if ($at === []) {
            return null;
        }
        $last = end($at);

        if (($tokens[$last + 1] ?? null) === 'accept' && self::fieldAt($document, array_slice($tokens, 0, $last + 1)) === 'slot') {
            return 'x-grout.accept on a slot field must be a non-empty list of unique widget descriptor names, '
                .'such as "@webnubs/widget-mcq" (FORM-057).';
        }
        if (($tokens[$last + 1] ?? null) === 'accept') {
            return 'x-grout.accept must be a non-empty list of unique lowercase media types, each type/subtype or type/*, '
                .'such as "image/*" or "application/pdf" (FORM-053).';
        }

        if ($last === count($tokens) - 1) {
            $node = $document;
            foreach ($tokens as $token) {
                $node = is_object($node) ? ($node->{$token} ?? null) : (is_array($node) ? ($node[$token] ?? null) : null);
            }
            if (is_object($node) && property_exists($node, 'accept') && ! in_array($node->field ?? null, ['asset-ref', 'slot'], true)) {
                return 'x-grout.accept is only allowed on an asset-ref or slot field (FORM-053). Remove it, or make this field one of those.';
            }
        }

        return null;
    }

    /** @param  list<string>  $tokens */
    private static function fieldAt(object $document, array $tokens): mixed
    {
        $node = $document;
        foreach ($tokens as $token) {
            $node = is_object($node) ? ($node->{$token} ?? null) : (is_array($node) ? ($node[$token] ?? null) : null);
        }

        return is_object($node) ? ($node->field ?? null) : null;
    }

    /** Which requirement a Grout meta-schema failure breaks. */
    private static function groutRule(string $pointer, ValidationError $error): string
    {
        $tokens = Pointer::tokens($pointer);
        $missing = $error->keyword() === 'required' ? ($error->args()['missing'] ?? []) : [];

        return match (true) {
            end($tokens) === 'format' => 'FORM-020',
            $pointer === '/configVersion', $pointer === '' && in_array('configVersion', (array) $missing, true) => 'FORM-004',
            in_array('x-grout', $tokens, true) => 'FORM-006',
            $error->keyword() === 'not' => 'FORM-019',
            default => 'FORM-005',
        };
    }
}
