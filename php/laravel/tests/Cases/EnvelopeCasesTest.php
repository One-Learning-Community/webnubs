<?php

namespace Tests\Cases;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use WebNubs\Laravel\Validation\Envelope\EnvelopeCheck;

/** Every case under spec/cases/envelope/, by the rule in spec/cases/README.md. */
final class EnvelopeCasesTest extends TestCase
{
    public const KIND = 'envelope';

    public const EXCEPT = [];

    /** @return array<string, array{object, object}> */
    public static function cases(): array
    {
        return CaseFiles::rows(self::KIND, self::EXCEPT);
    }

    #[DataProvider('cases')]
    public function test_the_case(object $group, object $test): void
    {
        $slotFields = isset($group->slotFields) ? json_decode(json_encode($group->slotFields), true) : null;
        $verdict = (new EnvelopeCheck)->check($test->envelope, $slotFields === null ? null
            : fn (object $entry) => $slotFields[$entry->module->url ?? ''] ?? null);

        $actual = [];
        foreach ($verdict->faults as $fault) {
            $actual[$fault->pointer][] = $fault->code;
        }

        $this->assertSame($test->valid, $verdict->valid, json_encode($verdict->faults, JSON_UNESCAPED_SLASHES));
        if (! $test->valid) {
            $this->assertNull(Agreement::check($actual, Agreement::expected($test->faults)));
        }
    }
}
