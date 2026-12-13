<?php

namespace Tests\Delivery;

use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Delivery\Events\EloquentEventSink;
use WebNubs\Laravel\Delivery\Events\EventSink;
use WebNubs\Laravel\Delivery\Models\LearningEvent;

class EloquentEventSinkTest extends PackageTestCase
{
    #[Test]
    public function the_default_sink_is_eloquent(): void
    {
        $this->assertInstanceOf(EloquentEventSink::class, $this->app->make(EventSink::class));
    }

    #[Test]
    public function an_event_is_stored_as_received_and_attributed(): void
    {
        $event = '{"verb":"answered","result":{},"extensions":{"0":"z"}}';

        $this->app->make(EventSink::class)->record('learner-a', 'demo', 'w1', 'answered', $event);

        $row = LearningEvent::sole();
        $this->assertSame('learner-a', $row->learner_key);
        $this->assertSame('demo', $row->content_id);
        $this->assertSame('w1', $row->widget_id);
        $this->assertSame('answered', $row->verb);
        $this->assertSame($event, $row->event);
    }

    #[Test]
    public function an_event_may_have_no_widget(): void
    {
        $this->app->make(EventSink::class)->record('learner-a', 'demo', null, 'launched', '{}');

        $this->assertNull(LearningEvent::sole()->widget_id);
    }
}
