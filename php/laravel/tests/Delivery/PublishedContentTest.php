<?php

namespace Tests\Delivery;

use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;
use WebNubs\Laravel\Delivery\Content\PublishedContent;

class PublishedContentTest extends TestCase
{
    private function content(): PublishedContent
    {
        $envelope = json_decode('{"schemaVersion":1,"widgets":[{"widgetId":"w1","module":"m.js","config":{},"configVersion":1,"extra":{"k":1}},{"widgetId":"w2","module":"n.js","config":{"0":"z"},"configVersion":2}]}', false);

        return new PublishedContent('demo', $envelope);
    }

    #[Test]
    public function the_display_title_is_the_hosts_title_or_else_the_id(): void
    {
        $this->assertSame('Photosynthesis', (new PublishedContent('demo', (object) [], 'Photosynthesis'))->displayTitle());
        $this->assertSame('demo', (new PublishedContent('demo', (object) []))->displayTitle());
        $this->assertSame('demo', (new PublishedContent('demo', (object) [], ''))->displayTitle());
    }

    #[Test]
    public function it_knows_its_widgets(): void
    {
        $this->assertTrue($this->content()->hasWidget('w2'));
        $this->assertFalse($this->content()->hasWidget('w3'));
    }

    #[Test]
    public function widgets_are_shallow_arrays_with_config_kept_in_object_mode(): void
    {
        $widgets = $this->content()->widgets();

        $this->assertSame(['w1', 'w2'], array_column($widgets, 'widgetId'));
        $this->assertSame('m.js', $widgets[0]['module']);
        $this->assertSame(1, $widgets[0]['configVersion']);
        $this->assertEquals(new \stdClass, $widgets[0]['config']);
        $this->assertInstanceOf(\stdClass::class, $widgets[1]['config']);
        $this->assertEquals((object) ['k' => 1], $widgets[0]['extra']);
    }

    #[Test]
    public function an_envelope_without_widgets_has_none(): void
    {
        $content = new PublishedContent('demo', (object) []);

        $this->assertSame([], $content->widgets());
        $this->assertFalse($content->hasWidget('w1'));
    }
}
