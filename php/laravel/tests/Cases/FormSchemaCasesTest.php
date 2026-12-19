<?php

namespace Tests\Cases;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use WebNubs\Laravel\Validation\FormSchema\FormSchemaCheck;
use WebNubs\Laravel\Validation\SlotFields;

/** Every case under spec/cases/form-schema/, by the rule in spec/cases/README.md. */
final class FormSchemaCasesTest extends TestCase
{
    public const KIND = 'form-schema';

    public const EXCEPT = [];

    /** @return array<string, array{object, object}> */
    public static function cases(): array
    {
        return CaseFiles::rows(self::KIND, self::EXCEPT);
    }

    #[DataProvider('cases')]
    public function test_the_case(object $group, object $test): void
    {
        $verdict = (new FormSchemaCheck)->check(json_encode($test->schema, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION));

        $actual = [];
        foreach ($verdict->problems as $problem) {
            $actual[$problem->pointer] ??= [];
        }

        $this->assertSame($test->valid, $verdict->ok, json_encode($verdict->problems, JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT));
        if ($test->valid && isset($test->slotFields)) {
            $this->assertSame(json_decode(json_encode($test->slotFields), true), SlotFields::of($test->schema));
        }
        if (! $test->valid) {
            $this->assertNull(Agreement::check($actual, Agreement::expected($test->errors)), json_encode($verdict->problems, JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT));
        }
    }
}
