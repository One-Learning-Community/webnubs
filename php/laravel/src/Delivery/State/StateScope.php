<?php

namespace WebNubs\Laravel\Delivery\State;

/**
 * Where one widget's state lives: (learner, content, widget).
 *
 * The store never sees a Request. The learner arrives as a string; the content and widget come
 * from the route, never from a body.
 */
final readonly class StateScope
{
    public function __construct(
        public string $learnerKey,
        public string $contentId,
        public string $widgetId,
    ) {}
}
