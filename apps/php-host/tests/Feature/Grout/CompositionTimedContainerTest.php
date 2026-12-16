<?php

namespace Tests\Feature\Grout;

use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Tests\Feature\Grout\Concerns\ComposesContent;
use Tests\TestCase;

/**
 * A container whose module declares `slotTiming: timeline` (MODULE-040), as the video widget
 * does: each slot carries a time (ENVELOPE-044), in order (ENVELOPE-045), its gates look back
 * (ENVELOPE-046), and the editor can write the "require answers" chain of gates for it.
 *
 * The reference container's module stands in for the video's here, marked as timed, so the
 * host's rules are tested without a second installed widget.
 */
class CompositionTimedContainerTest extends TestCase
{
    use ComposesContent;
    use RefreshDatabase;

    private const ESTIMATE = 'widgets/webnubs-estimate.js';

    private const CONTAINER = 'widgets/webnubs-widget-container.js';

    private const POLICIES = ['aggregationPolicy' => 'mean', 'unattemptedChildPolicy' => 'count-as-zero'];

    protected function setUp(): void
    {
        parent::setUp();

        $this->setUpAuthoring();
        $this->authorWorld();
        $this->attachElementManifest($this->modules[self::CONTAINER], 'container');
    }

    protected function tearDown(): void
    {
        $this->tearDownAuthoring();

        parent::tearDown();
    }

    #[Test]
    public function a_timed_container_stores_each_slots_time_and_orders_the_slots_by_it(): void
    {
        [$publicId, $video, $a, $b] = $this->world(timed: true);

        $this->edit($publicId, $video, [
            ['slotId' => 'late', 'childWidgetId' => $b, 'label' => 'Recap', 'at' => 250],
            ['slotId' => 'early', 'childWidgetId' => $a, 'label' => 'Check-in', 'at' => 90.5],
        ])->assertOk()->assertJson(['ok' => true]);

        $slots = self::draft($publicId)[0]['slots'];
        $this->assertSame(['early', 'late'], array_map(fn ($slot) => $slot->slotId, $slots));
        $this->assertSame(90.5, $slots[0]->at);
        $this->assertSame(250, $slots[1]->at);
    }

    /** @return array<string, array{array<string, mixed>, string, string}> */
    public static function refusedSlots(): array
    {
        return [
            'a timed container with a slot that has no time' => [['label' => 'Check-in'], 'MODULE-040', 'needs a time'],
            'a negative time' => [['label' => 'Check-in', 'at' => -1], 'ENVELOPE-044', 'minutes and seconds'],
            'a time written as text' => [['label' => 'Check-in', 'at' => '1:30'], 'ENVELOPE-044', 'minutes and seconds'],
        ];
    }

    #[Test]
    #[DataProvider('refusedSlots')]
    public function a_bad_or_missing_time_on_a_timed_container_is_refused_and_nothing_written(array $slot, string $rule, string $says): void
    {
        [$publicId, $video, $a] = $this->world(timed: true);
        $before = self::columns($publicId);

        $answer = self::answer($this->edit($publicId, $video, [['slotId' => 's', 'childWidgetId' => $a] + $slot])->assertOk());

        $this->assertFalse($answer->ok);
        $this->assertSame($rule, $answer->rule, $answer->message);
        $this->assertStringContainsString($says, $answer->message);
        $this->assertSame($before, self::columns($publicId));
    }

    #[Test]
    public function a_container_that_is_not_timed_refuses_a_time(): void
    {
        [$publicId, $steps, $a] = $this->world(timed: false);

        $answer = self::answer($this->edit($publicId, $steps, [['slotId' => 's', 'childWidgetId' => $a, 'label' => 'Step', 'at' => 30]])->assertOk());

        $this->assertFalse($answer->ok);
        $this->assertSame('MODULE-040', $answer->rule, $answer->message);
    }

    #[Test]
    public function a_gate_waiting_on_a_later_slot_is_refused_on_a_timed_container(): void
    {
        [$publicId, $video, $a, $b] = $this->world(timed: true);

        $answer = self::answer($this->edit($publicId, $video, [
            ['slotId' => 'one', 'childWidgetId' => $a, 'label' => 'One', 'at' => 30],
            ['slotId' => 'two', 'childWidgetId' => $b, 'label' => 'Two', 'at' => 90],
        ], [['slotId' => 'one', 'observedSlotId' => 'two', 'aspect' => 'complete', 'equals' => true]])->assertOk());

        $this->assertFalse($answer->ok);
        $this->assertSame('ENVELOPE-046', $answer->rule, $answer->message);
    }

    #[Test]
    public function require_answers_writes_the_chain_over_the_saved_order_including_new_slots(): void
    {
        [$publicId, $video, $a, $b, $c] = $this->world(timed: true);

        $this->edit($publicId, $video, [
            ['childWidgetId' => $c, 'label' => 'Recap', 'at' => 300],
            ['slotId' => 'one', 'childWidgetId' => $a, 'label' => 'One', 'at' => 30],
            ['slotId' => 'two', 'childWidgetId' => $b, 'label' => 'Two', 'at' => 90],
        ], [['slotId' => 'one', 'observedSlotId' => 'two', 'aspect' => 'attempted', 'equals' => false]], requireAnswers: true)->assertOk()->assertJson(['ok' => true]);

        $entry = self::draft($publicId)[0];
        $ids = array_map(fn ($slot) => $slot->slotId, $entry['slots']);
        $this->assertSame('one', $ids[0]);
        $this->assertSame('two', $ids[1]);
        $this->assertEquals([
            (object) ['slotId' => 'two', 'observedSlotId' => 'one', 'aspect' => 'complete', 'equals' => true],
            (object) ['slotId' => $ids[2], 'observedSlotId' => 'two', 'aspect' => 'complete', 'equals' => true],
        ], $entry['gates']);
    }

    #[Test]
    public function unticking_require_answers_clears_the_chain_and_leaving_it_alone_keeps_any_gates(): void
    {
        [$publicId, $video, $a, $b] = $this->world(timed: true);
        $slots = [
            ['slotId' => 'one', 'childWidgetId' => $a, 'label' => 'One', 'at' => 30],
            ['slotId' => 'two', 'childWidgetId' => $b, 'label' => 'Two', 'at' => 90],
        ];
        $this->edit($publicId, $video, $slots, [], requireAnswers: true)->assertOk();

        $this->edit($publicId, $video, $slots, [['slotId' => 'two', 'observedSlotId' => 'one', 'aspect' => 'complete', 'equals' => true]], requireAnswers: false)->assertOk();
        $this->assertSame([], self::draft($publicId)[0]['gates']);

        $custom = [['slotId' => 'two', 'observedSlotId' => 'one', 'aspect' => 'responded', 'equals' => true]];
        $this->edit($publicId, $video, $slots, $custom)->assertOk();
        $this->assertEquals([(object) $custom[0]], self::draft($publicId)[0]['gates']);
    }

    #[Test]
    public function unticking_require_answers_in_the_save_that_reorders_the_slots_still_clears_the_chain(): void
    {
        [$publicId, $video, $a, $b] = $this->world(timed: true);
        $slots = [
            ['slotId' => 'one', 'childWidgetId' => $a, 'label' => 'One', 'at' => 30],
            ['slotId' => 'two', 'childWidgetId' => $b, 'label' => 'Two', 'at' => 90],
        ];
        $this->edit($publicId, $video, $slots, [], requireAnswers: true)->assertOk();
        $saved = array_map(fn ($gate) => (array) $gate, self::draft($publicId)[0]['gates']);

        // The page sends back the gates it showed, the old chain, with "one" moved after "two".
        $slots[0]['at'] = 120;
        $this->edit($publicId, $video, $slots, $saved, requireAnswers: false)->assertOk()->assertJson(['ok' => true]);
        $this->assertSame([], self::draft($publicId)[0]['gates']);
    }

    #[Test]
    public function the_editor_keeps_a_fraction_of_a_second(): void
    {
        [$publicId, $video, $a] = $this->world(timed: true);
        $this->edit($publicId, $video, [['slotId' => 'one', 'childWidgetId' => $a, 'label' => 'One', 'at' => 90.25]])->assertOk();

        $html = $this->get("/author/content/{$publicId}/containers/{$video}")->assertOk()->getContent();
        $this->assertStringContainsString('name="at" value="1:30.25"', $html);
    }

    #[Test]
    public function the_editor_shows_times_and_the_answer_chain_only_for_a_timed_container(): void
    {
        [$publicId, $video, $a, $b] = $this->world(timed: true);
        $slots = [
            ['slotId' => 'one', 'childWidgetId' => $a, 'label' => 'One', 'at' => 90],
            ['slotId' => 'two', 'childWidgetId' => $b, 'label' => 'Two', 'at' => 3725],
        ];
        $this->edit($publicId, $video, $slots, [], requireAnswers: true)->assertOk();

        $html = $this->get("/author/content/{$publicId}/containers/{$video}")->assertOk()->getContent();
        $this->assertStringContainsString('name="at" value="1:30"', $html);
        $this->assertStringContainsString('name="at" value="1:02:05"', $html);
        $this->assertMatchesRegularExpression('/<input type="checkbox" name="requireAnswers"[^>]*\bchecked\b/', $html);
        $this->assertStringNotContainsString('This container has custom gates.', $html);

        $this->edit($publicId, $video, $slots, [['slotId' => 'two', 'observedSlotId' => 'one', 'aspect' => 'responded', 'equals' => true]])->assertOk();
        $html = $this->get("/author/content/{$publicId}/containers/{$video}")->assertOk()->getContent();
        $this->assertStringContainsString('This container has custom gates.', $html);
        $this->assertMatchesRegularExpression('/<input type="checkbox" name="requireAnswers"[^>]*\bdisabled\b/', $html);
        $this->assertDoesNotMatchRegularExpression('/<input type="checkbox" name="requireAnswers"[^>]*\bchecked\b/', $html);
    }

    #[Test]
    public function the_editor_for_a_container_that_is_not_timed_shows_neither(): void
    {
        [$publicId, $steps, $a] = $this->world(timed: false);
        $this->edit($publicId, $steps, [['slotId' => 'one', 'childWidgetId' => $a, 'label' => 'One']])->assertOk();

        $html = $this->get("/author/content/{$publicId}/containers/{$steps}")->assertOk()->getContent();
        $this->assertStringNotContainsString('name="at"', $html);
        $this->assertStringNotContainsString('requireAnswers', $html);
    }

    /**
     * A draft with one container (timed or not) and three leaves.
     *
     * @return array{0: string, 1: string, 2: string, 3: string, 4: string}
     */
    private function world(bool $timed): array
    {
        $this->modules[self::CONTAINER]->update(['slot_timing' => $timed ? 'timeline' : null]);
        $publicId = $this->createContent('A video');
        $video = $this->addWidget($publicId, self::CONTAINER, 'Video', self::POLICIES);
        $a = $this->addWidget($publicId, self::ESTIMATE, 'Alpha');
        $b = $this->addWidget($publicId, self::ESTIMATE, 'Beta');
        $c = $this->addWidget($publicId, self::ESTIMATE, 'Gamma');

        return [$publicId, $video, $a, $b, $c];
    }

    private function edit(string $publicId, string $widgetId, mixed $slots, mixed $gates = [], ?bool $requireAnswers = null)
    {
        return $this->putRaw("/author/content/{$publicId}/container", json_encode([
            'widgetId' => $widgetId,
            'slots' => $slots,
            'aggregationPolicy' => 'mean',
            'unattemptedChildPolicy' => 'count-as-zero',
            'gates' => $gates,
        ] + ($requireAnswers === null ? [] : ['requireAnswers' => $requireAnswers]), self::JSON_FLAGS | JSON_THROW_ON_ERROR));
    }
}
