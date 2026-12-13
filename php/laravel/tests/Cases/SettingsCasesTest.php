<?php

namespace Tests\Cases;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use WebNubs\Laravel\Validation\Settings\SettingsCheck;

/** Every case under spec/cases/settings/, by the rule in spec/cases/README.md. */
final class SettingsCasesTest extends TestCase
{
    public const KIND = 'settings';

    /** Files left out of this runner. None: every settings check exists. */
    public const EXCEPT = [];

    /** @return array<string, array{object, object}> */
    public static function cases(): array
    {
        return CaseFiles::rows(self::KIND, self::EXCEPT);
    }

    #[DataProvider('cases')]
    public function test_the_case(object $group, object $test): void
    {
        $verdict = (new SettingsCheck)->check($test->value, $group->schema, $group->metadata ?? null);

        $actual = [];
        foreach ($verdict->errors as $error) {
            $actual[$error->pointer] ??= [];
            if ($error->check !== null) {
                $actual[$error->pointer][] = $error->check;
            }
        }

        $this->assertSame($test->valid, $verdict->valid, json_encode($verdict->errors, JSON_UNESCAPED_SLASHES));
        if (! $test->valid) {
            $this->assertNull(Agreement::check($actual, Agreement::expected($test->errors)));
        }
    }
}
