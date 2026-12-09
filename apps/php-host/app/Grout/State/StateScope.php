<?php

namespace App\Grout\State;

use App\Models\ContentInstance;

/**
 * Where one widget's state lives: (learner, content, widget).
 *
 * The store never sees a Request. The learner arrives as a string, and the only thing that
 * produces one is App\Grout\Learner\LearnerResolver; the content and widget come from the
 * route, never from a body.
 */
final readonly class StateScope
{
    public function __construct(
        public string $learnerKey,
        public ContentInstance $content,
        public string $widgetId,
    ) {}
}
