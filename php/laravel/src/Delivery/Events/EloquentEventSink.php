<?php

namespace WebNubs\Laravel\Delivery\Events;

use WebNubs\Laravel\Delivery\Models\LearningEvent;

/** Stores each event as received, attributed to learner, content and widget by separate columns. */
final class EloquentEventSink implements EventSink
{
    public function record(string $learnerKey, string $contentId, ?string $widgetId, string $verb, string $canonicalEvent): void
    {
        LearningEvent::create([
            'learner_key' => $learnerKey,
            'content_id' => $contentId,
            'widget_id' => $widgetId,
            'verb' => $verb,
            'event' => $canonicalEvent,
        ]);
    }
}
