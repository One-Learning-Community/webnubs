<?php

namespace Tests\Validation;

use PHPUnit\Framework\Attributes\Test;
use Tests\Delivery\Page\PreparesPages;
use Tests\PackageTestCase;
use WebNubs\Laravel\Validation\Envelope\EnvelopeFault;
use WebNubs\Laravel\Validation\Envelope\SlotTimingCheck;

/**
 * MODULE-040 at authoring time: a container whose module declares `slotTiming: "timeline"`
 * needs a time on every slot, and one whose module does not can't carry any. The check that
 * needs the installed module, which EnvelopeCheck (the document alone) cannot make.
 */
final class SlotTimingCheckTest extends PackageTestCase
{
    use PreparesPages;

    protected function setUp(): void
    {
        parent::setUp();
        $this->preparePages(runtime: false, player: false);
        $this->installModule('widgets/video.js')->update(['slot_timing' => 'timeline']);
        $this->installModule('widgets/steps.js');
    }

    protected function tearDown(): void
    {
        $this->tearDownDistributionRoots();
        parent::tearDown();
    }

    #[Test]
    public function a_timeline_container_needs_a_time_on_every_slot(): void
    {
        $faults = $this->check('widgets/video.js', [['slotId' => 'a', 'at' => 30], ['slotId' => 'b']]);

        $this->assertSame([['slot-time-missing', '/widgets/0/slots/1']], $faults);
    }

    #[Test]
    public function a_container_presenting_steps_refuses_a_time(): void
    {
        $faults = $this->check('widgets/steps.js', [['slotId' => 'a'], ['slotId' => 'b', 'at' => 30]]);

        $this->assertSame([['slot-time-on-steps', '/widgets/0/slots/1/at']], $faults);
    }

    #[Test]
    public function matching_slots_a_leaf_and_a_module_that_is_not_installed_pass(): void
    {
        $this->assertSame([], $this->check('widgets/video.js', [['slotId' => 'a', 'at' => 0]]));
        $this->assertSame([], $this->check('widgets/steps.js', [['slotId' => 'a']]));
        $this->assertSame([], $this->check('widgets/unknown.js', [['slotId' => 'a']]));

        $leaf = json_decode('{"widgets":[{"widgetId":"x","module":"widgets/video.js"}]}');
        $this->assertSame([], $this->app->make(SlotTimingCheck::class)->check($leaf));
    }

    /**
     * @param  list<array<string, mixed>>  $slots
     * @return list<array{string, string}>
     */
    private function check(string $module, array $slots): array
    {
        $envelope = json_decode(json_encode(['widgets' => [['widgetId' => 'c', 'module' => $module, 'slots' => $slots]]]));

        return array_map(
            fn (EnvelopeFault $fault) => [$fault->code, $fault->pointer],
            $this->app->make(SlotTimingCheck::class)->check($envelope),
        );
    }
}
