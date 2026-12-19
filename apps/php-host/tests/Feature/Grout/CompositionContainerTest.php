<?php

namespace Tests\Feature\Grout;

use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use stdClass;
use Tests\Feature\Grout\Concerns\ComposesContent;
use Tests\TestCase;

/**
 * Containers in a saved document (nested containers, part 2): every §11 rule, ENVELOPE-032's
 * label, the gate grammar and each container's agreement with its slots (ENVELOPE-048) are
 * refused server-side on every save, with the rule and nothing written.
 */
class CompositionContainerTest extends TestCase
{
    use ComposesContent;
    use RefreshDatabase;

    private const ESTIMATE = 'widgets/webnubs-estimate.js';

    private const CONTAINER = 'widgets/webnubs-widget-container.js';

    protected function setUp(): void
    {
        parent::setUp();

        $this->setUpAuthoring();
        $this->authorWorld();
    }

    protected function tearDown(): void
    {
        $this->tearDownAuthoring();

        parent::tearDown();
    }

    #[Test]
    public function the_world_saves(): void
    {
        [$publicId] = $this->world();

        $this->assertCount(5, self::draft($publicId));
    }

    /** @return array<string, array{\Closure(string, string, string, string): array, string}> */
    public static function refusedEdits(): array
    {
        $slot = fn (string $id, string $child, string $label = 'A step') => ['slotId' => $id, 'childWidgetId' => $child, 'label' => $label];

        return [
            'dangling child' => [fn ($s, $g, $h, $o) => [[$slot('a', 'ghost')], 'mean', 'count-as-zero', []], 'ENVELOPE-031'],
            'duplicate child' => [fn ($s, $g, $h, $o) => [[$slot('a', $g), $slot('b', $g)], 'mean', 'count-as-zero', []], 'ENVELOPE-040'],
            'duplicate slot id' => [fn ($s, $g, $h, $o) => [[$slot('a', $g), $slot('a', $h)], 'mean', 'count-as-zero', []], 'ENVELOPE-031'],
            'claimed by another container' => [fn ($s, $g, $h, $o) => [[$slot('a', $h)], 'mean', 'count-as-zero', []], 'ENVELOPE-040'],
            'claims itself' => [fn ($s, $g, $h, $o) => [[$slot('a', $s)], 'mean', 'count-as-zero', []], 'ENVELOPE-031'],
            'empty child id' => [fn ($s, $g, $h, $o) => [[$slot('a', '')], 'mean', 'count-as-zero', []], 'ENVELOPE-031'],
            'slots not a list' => [fn ($s, $g, $h, $o) => [(object) ['a' => $slot('a', $g)], 'mean', 'count-as-zero', []], 'ENVELOPE-031'],
            'missing label' => [fn ($s, $g, $h, $o) => [[['slotId' => 'a', 'childWidgetId' => $g]], 'mean', 'count-as-zero', []], 'ENVELOPE-032'],
            'empty label' => [fn ($s, $g, $h, $o) => [[$slot('a', $g, '')], 'mean', 'count-as-zero', []], 'ENVELOPE-032'],
            'whitespace label' => [fn ($s, $g, $h, $o) => [[$slot('a', $g, '   ')], 'mean', 'count-as-zero', []], 'ENVELOPE-032'],
            'control in label' => [fn ($s, $g, $h, $o) => [[$slot('a', $g, "Pick\u{0007}")], 'mean', 'count-as-zero', []], 'ENVELOPE-032'],
            'label not a string' => [fn ($s, $g, $h, $o) => [[['slotId' => 'a', 'childWidgetId' => $g, 'label' => 3]], 'mean', 'count-as-zero', []], 'ENVELOPE-032'],
            'unknown aggregation' => [fn ($s, $g, $h, $o) => [[$slot('a', $g)], 'median', 'count-as-zero', []], 'ENVELOPE-033'],
            'weighted' => [fn ($s, $g, $h, $o) => [[$slot('a', $g)], 'weighted', 'count-as-zero', []], 'CONTAINER-008'],
            'aggregation not a string' => [fn ($s, $g, $h, $o) => [[$slot('a', $g)], null, 'count-as-zero', []], 'ENVELOPE-033'],
            'unknown unattempted' => [fn ($s, $g, $h, $o) => [[$slot('a', $g)], 'mean', 'skip', []], 'ENVELOPE-034'],
            'gates not a list' => [fn ($s, $g, $h, $o) => [[$slot('a', $g)], 'mean', 'count-as-zero', (object) []], 'ENVELOPE-035'],
            'gate names a missing slot' => [fn ($s, $g, $h, $o) => [[$slot('a', $g)], 'mean', 'count-as-zero', [['slotId' => 'zz', 'observedSlotId' => 'a', 'aspect' => 'responded', 'equals' => true]]], 'ENVELOPE-035'],
            'gate observes a missing slot' => [fn ($s, $g, $h, $o) => [[$slot('a', $g)], 'mean', 'count-as-zero', [['slotId' => 'a', 'observedSlotId' => 'zz', 'aspect' => 'responded', 'equals' => true]]], 'ENVELOPE-035'],
            'unknown aspect' => [fn ($s, $g, $h, $o) => [[$slot('a', $g), $slot('b', 'x-free-abcd')], 'mean', 'count-as-zero', [['slotId' => 'b', 'observedSlotId' => 'a', 'aspect' => 'score', 'equals' => true]]], 'CONTAINER-028'],
            'equals not a boolean' => [fn ($s, $g, $h, $o) => [[$slot('a', $g), $slot('b', 'x-free-abcd')], 'mean', 'count-as-zero', [['slotId' => 'b', 'observedSlotId' => 'a', 'aspect' => 'responded', 'equals' => 'yes']]], 'ENVELOPE-035'],
            'gate observes itself' => [fn ($s, $g, $h, $o) => [[$slot('a', $g)], 'mean', 'count-as-zero', [['slotId' => 'a', 'observedSlotId' => 'a', 'aspect' => 'responded', 'equals' => true]]], 'ENVELOPE-035'],
            'two gates on one slot' => [fn ($s, $g, $h, $o) => [[$slot('a', $g), $slot('b', 'x-free-abcd')], 'mean', 'count-as-zero', [
                ['slotId' => 'b', 'observedSlotId' => 'a', 'aspect' => 'responded', 'equals' => true],
                ['slotId' => 'b', 'observedSlotId' => 'a', 'aspect' => 'complete', 'equals' => true],
            ]], 'ENVELOPE-035'],
            'a gate with an extra key' => [fn ($s, $g, $h, $o) => [[$slot('a', $g), $slot('b', 'x-free-abcd')], 'mean', 'count-as-zero', [['slotId' => 'b', 'observedSlotId' => 'a', 'aspect' => 'responded', 'equals' => true, 'not' => true]]], 'ENVELOPE-035'],
        ];
    }

    #[Test]
    #[DataProvider('refusedEdits')]
    public function every_structural_rule_is_refused_with_its_rule_and_nothing_written(\Closure $edit, string $rule): void
    {
        [$publicId, $steps, $gas, $hours, $other] = $this->world();
        $before = self::columns($publicId);
        [$slots, $aggregation, $unattempted, $gates] = $edit($steps, $gas, $hours, $other);

        $answer = self::answer($this->edit($publicId, $steps, $slots, $aggregation, $unattempted, $gates)->assertOk());

        $this->assertFalse($answer->ok);
        $this->assertSame($rule, $answer->rule, $answer->message);
        $this->assertNotSame('', $answer->message);
        $this->assertSame($before, self::columns($publicId));
    }

    #[Test]
    public function a_container_can_hold_a_container(): void
    {
        [$publicId, $steps, $gas, , $other] = $this->world();

        $this->edit($publicId, $steps, [
            ['slotId' => 'quiz', 'childWidgetId' => $other, 'label' => 'Mini quiz'],
            ['slotId' => 'gas', 'childWidgetId' => $gas, 'label' => 'Pick the gas'],
        ])->assertOk()->assertExactJson(['ok' => true]);

        $this->assertSame($other, self::draft($publicId)[0]['slots'][0]->childWidgetId);
    }

    #[Test]
    public function containers_holding_one_another_are_refused_as_envelope_047(): void
    {
        [$publicId, $steps, , $hours, $other] = $this->world();
        $this->edit($publicId, $steps, [['slotId' => 'quiz', 'childWidgetId' => $other, 'label' => 'Mini quiz']])
            ->assertOk()->assertExactJson(['ok' => true]);
        $before = self::columns($publicId);

        $answer = self::answer($this->edit($publicId, $other, [
            ['slotId' => 'o', 'childWidgetId' => $hours, 'label' => 'Hours'],
            ['slotId' => 'back', 'childWidgetId' => $steps, 'label' => 'Back'],
        ])->assertOk());

        $this->assertFalse($answer->ok);
        $this->assertSame('ENVELOPE-047', $answer->rule, $answer->message);
        $this->assertSame($before, self::columns($publicId));
    }

    #[Test]
    public function a_slot_member_carrying_a_position_an_extra_key_or_a_retired_time_is_refused_naming_the_key(): void
    {
        [$publicId, $steps, $gas] = $this->world();
        $before = self::columns($publicId);

        foreach (['order' => 'ENVELOPE-027', 'colour' => 'ENVELOPE-028', 'at' => 'ENVELOPE-028'] as $key => $named) {
            $answer = self::answer($this->edit($publicId, $steps, [['slotId' => 'a', 'childWidgetId' => $gas, 'label' => 'A', $key => 1]])->assertOk());
            $this->assertSame('ENVELOPE-028', $answer->rule);
            $this->assertStringContainsString($named, $answer->message);
            $this->assertStringContainsString("\"{$key}\"", $answer->message);
        }

        $this->assertSame($before, self::columns($publicId));
    }

    /** @return array<string, array{\Closure(array<string, mixed>): array<string, mixed>, string, string}> */
    public static function disagreements(): array
    {
        return [
            'settings lack a slot' => [fn (array $e) => ['config' => (object) ['steps' => []]] + $e, 'envelope:config-slot-missing', '/widgets/0/slots/0'],
            'settings name a slot the entry lacks' => [fn (array $e) => ['config' => (object) ['steps' => [(object) ['slot' => 'a'], (object) ['slot' => 'zz']]]] + $e, 'envelope:config-slot-unknown', '/widgets/0/config/steps/1/slot'],
            'settings name a slot twice' => [fn (array $e) => ['config' => (object) ['steps' => [(object) ['slot' => 'a'], (object) ['slot' => 'a']]]] + $e, 'envelope:config-slot-repeated', '/widgets/0/config/steps/1/slot'],
        ];
    }

    #[Test]
    #[DataProvider('disagreements')]
    public function settings_and_slots_that_disagree_are_refused(\Closure $change, string $rule, string $pointer): void
    {
        [$publicId, $steps, $gas] = $this->world();
        $this->edit($publicId, $steps, [['slotId' => 'a', 'childWidgetId' => $gas, 'label' => 'A']])->assertOk()->assertExactJson(['ok' => true]);
        $before = self::columns($publicId);
        $widgets = self::draft($publicId);
        $widgets[0] = $change($widgets[0]);

        $answer = self::answer($this->saveDocument($publicId, $widgets)->assertOk());

        $this->assertSame($rule, $answer->rule, $answer->message);
        $this->assertSame($pointer, $answer->problems[0]->pointer);
        $this->assertSame($before, self::columns($publicId));
    }

    #[Test]
    public function the_same_slots_in_another_order_are_refused_as_slot_order(): void
    {
        [$publicId, $steps, $gas, , $other] = $this->world();
        $this->edit($publicId, $steps, [
            ['slotId' => 'a', 'childWidgetId' => $gas, 'label' => 'A'],
            ['slotId' => 'b', 'childWidgetId' => 'x-free-abcd', 'label' => 'B'],
        ])->assertOk()->assertExactJson(['ok' => true]);
        $widgets = self::draft($publicId);
        $widgets[0]['config'] = (object) ['steps' => [(object) ['slot' => 'b'], (object) ['slot' => 'a']]];

        $answer = self::answer($this->saveDocument($publicId, $widgets)->assertOk());

        $this->assertSame('envelope:slot-order', $answer->rule);
        $this->assertSame('/widgets/0/slots', $answer->problems[0]->pointer);
    }

    #[Test]
    public function a_containers_gates_survive_a_save_byte_for_byte(): void
    {
        [$publicId, $steps, $gas] = $this->world();
        $gates = [['slotId' => 'b', 'observedSlotId' => 'a', 'aspect' => 'responded', 'equals' => false]];

        $this->edit($publicId, $steps, [
            ['slotId' => 'a', 'childWidgetId' => $gas, 'label' => 'A'],
            ['slotId' => 'b', 'childWidgetId' => 'x-free-abcd', 'label' => 'B'],
        ], gates: $gates)->assertOk()->assertExactJson(['ok' => true]);

        $this->assertSame(json_encode($gates), json_encode(json_decode(self::columns($publicId)['draft_widgets'])[0]->gates));
    }

    // ---------------------------------------------------------------------------------------

    /**
     * A saved draft: an empty stepper, two leaves, a second stepper already holding the second
     * leaf, and a free leaf with a fixed id the refusal cases can name.
     *
     * @return array{0: string, 1: string, 2: string, 3: string, 4: string} content, container, leaf, claimed leaf, other container
     */
    private function world(): array
    {
        $publicId = $this->createContent('Unit steps', self::CONTAINER);
        $estimate = fn (string $id) => ['widgetId' => $id, 'module' => self::ESTIMATE, 'config' => new stdClass, 'configVersion' => 1];
        $this->saveDocument($publicId, [
            self::stepper('steps-abcd', []),
            $estimate('gas-abcd'),
            $estimate('hours-abcd'),
            self::stepper('other-abcd', [['slotId' => 'o', 'childWidgetId' => 'hours-abcd', 'label' => 'Hours']]),
            $estimate('x-free-abcd'),
        ])->assertOk()->assertExactJson(['ok' => true]);

        return [$publicId, 'steps-abcd', 'gas-abcd', 'hours-abcd', 'other-abcd'];
    }

    /**
     * A stepper entry whose settings place exactly its slots, in order (ENVELOPE-048), so a case
     * reaches the rule it is about.
     *
     * @return array<string, mixed>
     */
    private static function stepper(string $widgetId, mixed $slots, mixed $aggregation = 'mean', mixed $unattempted = 'count-as-zero', mixed $gates = null): array
    {
        $ids = [];
        foreach (is_array($slots) && array_is_list($slots) ? $slots : [] as $slot) {
            if (is_array($slot) && is_string($slot['slotId'] ?? null)) {
                $ids[] = (object) ['slot' => $slot['slotId']];
            }
        }
        $entry = [
            'widgetId' => $widgetId,
            'module' => self::CONTAINER,
            'config' => (object) ['steps' => $ids],
            'configVersion' => 2,
            'slots' => $slots,
            'aggregationPolicy' => $aggregation,
            'unattemptedChildPolicy' => $unattempted,
        ];
        if ($gates !== null) {
            $entry['gates'] = $gates;
        }

        return $entry;
    }

    /** Save the draft with one container's slots, policies and gates replaced. */
    private function edit(string $publicId, string $widgetId, mixed $slots, mixed $aggregation = 'mean', mixed $unattempted = 'count-as-zero', mixed $gates = [])
    {
        $widgets = array_map(
            fn (array $entry) => $entry['widgetId'] === $widgetId ? self::stepper($widgetId, $slots, $aggregation, $unattempted, $gates) : $entry,
            self::draft($publicId),
        );

        return $this->saveDocument($publicId, $widgets);
    }
}
