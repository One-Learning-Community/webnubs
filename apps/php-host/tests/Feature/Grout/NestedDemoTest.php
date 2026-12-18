<?php

namespace Tests\Feature\Grout;

use App\Grout\Authoring\StructureCheck;
use App\Models\ContentInstance;
use Database\Seeders\NestedDemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;
use WebNubs\Laravel\Validation\Envelope\SlotTimingCheck;

/** The nested demo is well formed three containers deep, and its page renders (CONTAINER-032). */
class NestedDemoTest extends TestCase
{
    use RefreshDatabase;

    #[Test]
    public function the_nested_demo_passes_the_structure_and_slot_time_checks_and_renders(): void
    {
        $this->seed(NestedDemoSeeder::class);
        $content = ContentInstance::where('public_id', 'nested-demo')->firstOrFail();
        $widgets = json_decode($content->getRawOriginal('widgets'), true, 512, JSON_THROW_ON_ERROR);
        $objects = json_decode($content->getRawOriginal('widgets'), false, 512, JSON_THROW_ON_ERROR);

        $this->assertSame([], app(StructureCheck::class)->check(array_map(
            fn (array $entry, object $raw) => [...$entry, 'config' => $raw->config],
            $widgets,
            $objects,
        )));
        $this->assertSame([], app(SlotTimingCheck::class)->check((object) ['widgets' => $objects]));

        $this->get('/content/nested-demo')->assertOk();
    }
}
