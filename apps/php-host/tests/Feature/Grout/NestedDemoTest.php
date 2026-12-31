<?php

namespace Tests\Feature\Grout;

use App\Models\ContentInstance;
use Database\Seeders\NestedDemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;
use WebNubs\Laravel\Validation\Envelope\EnvelopeCheck;

/**
 * The nested demo is well formed three containers deep, and its page renders (CONTAINER-032).
 * Its agreement with the slot fields is SeededContentCheckTest's, which records the widgets' real schemas.
 */
class NestedDemoTest extends TestCase
{
    use RefreshDatabase;

    #[Test]
    public function the_nested_demo_passes_the_structure_check_and_renders(): void
    {
        $this->seed(NestedDemoSeeder::class);
        $content = ContentInstance::where('public_id', 'nested-demo')->firstOrFail();
        $widgets = json_decode($content->getRawOriginal('widgets'), false, 512, JSON_THROW_ON_ERROR);

        $this->assertSame([], app(EnvelopeCheck::class)->check((object) ['widgets' => $widgets])->faults);

        $this->get('/content/nested-demo')->assertOk();
    }
}
