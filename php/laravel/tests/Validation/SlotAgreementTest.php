<?php

namespace Tests\Validation;

use PHPUnit\Framework\TestCase;
use WebNubs\Laravel\Validation\Envelope\SlotAgreement;

/** ENVELOPE-048, beyond the shared cases: order of reporting and shapes the cases do not hold. */
final class SlotAgreementTest extends TestCase
{
    private const STEPPER = 'https://cdn.example.test/stepper.js';

    private static function fieldsFor(object $entry): ?array
    {
        return ($entry->module->url ?? null) === self::STEPPER ? [['pattern' => '/steps/*/slot', 'containers' => true]] : null;
    }

    private static function stepper(string $id, array $configIds, array $slots): array
    {
        return ['widgetId' => $id, 'configVersion' => 2, 'module' => ['url' => self::STEPPER, 'integrity' => 'sha256-x'],
            'config' => ['steps' => array_map(fn ($slot) => ['slot' => $slot], $configIds)],
            'slots' => array_map(fn ($pair) => ['slotId' => $pair[0], 'childWidgetId' => $pair[1], 'label' => 'S'], $slots)];
    }

    private static function codes(array $widgets): array
    {
        $doc = json_decode(json_encode(['widgets' => $widgets]));

        return array_map(fn ($f) => [$f->code, $f->pointer], SlotAgreement::faults($doc, self::fieldsFor(...)));
    }

    public function test_agreeing_slots_pass(): void
    {
        $this->assertSame([], self::codes([self::stepper('a', ['s1', 's2'], [['s1', 'x'], ['s2', 'y']])]));
    }

    public function test_slot_order_only_when_nothing_else_is_wrong(): void
    {
        $this->assertSame([['slot-order', '/widgets/0/slots']], self::codes([self::stepper('a', ['s2', 's1'], [['s1', 'x'], ['s2', 'y']])]));
        $this->assertSame([['config-slot-missing', '/widgets/0/slots/0']], self::codes([self::stepper('a', ['s2'], [['s1', 'x'], ['s2', 'y']])]));
    }

    public function test_unknown_modules_and_wrong_shapes_are_left_alone(): void
    {
        $this->assertSame([], self::codes([['widgetId' => 'q', 'module' => ['url' => 'https://x/y.js'], 'slots' => 'no']]));
        $this->assertSame([], SlotAgreement::faults(null, self::fieldsFor(...)));
        $this->assertSame([], SlotAgreement::faults(json_decode('{"widgets":[7,null]}'), self::fieldsFor(...)));
    }
}
