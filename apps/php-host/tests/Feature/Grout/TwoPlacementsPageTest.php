<?php

namespace Tests\Feature\Grout;

use Database\Seeders\DemoContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

/**
 * /content/{a}/with/{b}: the local-only page the two-placements browser test drives, two
 * contents through the player component, one import map and one boot script between them.
 */
class TwoPlacementsPageTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(DemoContentSeeder::class);
    }

    #[Test]
    public function it_renders_both_contents_as_placements_of_one_page(): void
    {
        config(['grout.authoring.enabled' => true]);

        $html = $this->get('/content/photosynthesis-demo/with/estimation-demo')->assertOk()->getContent();

        $this->assertSame(2, substr_count($html, 'data-grout-placement'));
        $this->assertSame(1, substr_count($html, '<script type="importmap"'));
        // Nothing is installed in this database, so each placement says so in its own status line,
        // naming its own widget: two placements, each judged alone.
        $this->assertStringContainsString('photosynthesis-inputs', $html);
        $this->assertStringContainsString('estimation-seconds-per-day', $html);
    }

    #[Test]
    public function it_is_not_there_unless_authoring_is_enabled(): void
    {
        config(['grout.authoring.enabled' => false]);

        $this->get('/content/photosynthesis-demo/with/estimation-demo')->assertNotFound();
    }
}
