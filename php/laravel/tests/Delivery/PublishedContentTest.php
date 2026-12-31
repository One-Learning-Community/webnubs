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

    #[Test]
    public function what_the_editor_saved_becomes_a_whole_envelope(): void
    {
        $json = '{"widgets":[{"widgetId":"w1","module":"m.js","config":{},"configVersion":1}],"metadata":{"assets":[]}}';

        foreach ([$json, json_decode($json)] as $document) {
            $content = PublishedContent::fromDocument('demo', $document, 'Photosynthesis');

            $this->assertSame('demo', $content->id);
            $this->assertSame('Photosynthesis', $content->displayTitle());
            $this->assertSame('{"schemaVersion":1,'.substr($json, 1), json_encode($content->envelope));
            $this->assertEquals(new \stdClass, $content->widgets()[0]['config']);
        }
    }

    #[Test]
    public function a_stored_envelope_keeps_only_its_document(): void
    {
        $content = PublishedContent::fromDocument('demo', '{"schemaVersion":7,"contentInstanceId":"other","widgets":[]}');

        $this->assertSame('{"schemaVersion":1,"widgets":[]}', json_encode($content->envelope));
    }

    #[Test]
    public function text_that_is_not_a_document_is_refused(): void
    {
        foreach (['', '{nope', '[]', '{}', '{"widgets":{}}'] as $text) {
            try {
                PublishedContent::fromDocument('demo', $text);
                $this->fail($text);
            } catch (\InvalidArgumentException $e) {
                $this->assertStringContainsString('"demo"', $e->getMessage());
            }
        }
    }
}
