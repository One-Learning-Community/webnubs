<?php

namespace WebNubs\Laravel\Delivery\Events;

/** Where a learning event goes. The event arrives as the canonical JSON text the viewer handed the adapter. */
interface EventSink
{
    public function record(string $learnerKey, string $contentId, ?string $widgetId, string $verb, string $canonicalEvent): void;
}
