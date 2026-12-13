<?php

namespace Tests\Validation;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use WebNubs\Laravel\Validation\Envelope\GateFaults;

/** The gate faults a shape-valid document cannot carry, which no case covers. */
final class GateFaultsTest extends TestCase
{
    /** @return array<string, array{mixed, ?string}> */
    public static function gates(): array
    {
        $ok = ['slotId' => 'b', 'observedSlotId' => 'a', 'aspect' => 'complete', 'equals' => true];

        return [
            'no gates' => [null, null],
            'not an array' => ['x', 'gates-not-an-array'],
            'a condition that is not an object' => [[1], 'gate-condition-not-an-object'],
            'a key outside the grammar' => [[(object) [...$ok, 'reason' => 'x']], 'gate-condition-key-not-in-the-grammar'],
            'a missing key' => [[(object) array_diff_key($ok, ['equals' => 1])], 'gate-condition-key-missing'],
            'an aspect nobody observes' => [[(object) [...$ok, 'aspect' => 'seen']], 'gate-aspect-not-observable'],
            'a value outside the aspect domain' => [[(object) [...$ok, 'equals' => 'yes']], 'gate-value-not-in-the-aspect-domain'],
            'a sound condition' => [[(object) $ok], null],
        ];
    }

    #[DataProvider('gates')]
    public function test_the_gate(mixed $gates, ?string $code): void
    {
        $fault = GateFaults::of('steps', ['a', 'b'], $gates, '/widgets/0/gates');
        $this->assertSame($code, $fault?->code);
        if ($fault !== null) {
            $this->assertSame('/widgets/0/gates', $fault->pointer);
        }
    }
}
