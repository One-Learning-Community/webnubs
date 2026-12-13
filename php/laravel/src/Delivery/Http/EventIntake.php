<?php

namespace WebNubs\Laravel\Delivery\Http;

use Illuminate\Http\Request;
use stdClass;
use WebNubs\Laravel\Delivery\Events\EventSink;
use WebNubs\Laravel\Delivery\State\AttemptRecord;

/**
 * One telemetry event: `{contentInstanceId, widgetId, event}`.
 *
 * `contentInstanceId` and `widgetId` are the attribution the VIEWER derived and handed the adapter
 * through its sink (TELEMETRY-021); they are checked against the envelope, so a request can file
 * an event only under a widget the content actually has, and only for the token's own learner.
 * `event` is stored exactly as decoded, in object mode, and nothing is added to it
 * (TELEMETRY-022/-023). Nothing is de-duplicated (TELEMETRY-024/-025).
 */
final class EventIntake
{
    public function __construct(
        private readonly LearnerScope $scopes,
        private readonly EventSink $sink,
        private readonly int $maxBytes,
    ) {}

    public function accept(Request $request): void
    {
        if (strlen($request->getContent()) > $this->maxBytes) {
            throw Refusal::tooLarge();
        }

        $body = $this->scopes->body($request);
        ['learnerKey' => $learner, 'content' => $content] = $this->scopes->forBody($request);

        $widgetId = $body->widgetId ?? null;
        if ($widgetId !== null && ! is_string($widgetId)) {
            throw Refusal::unprocessable('widgetId', 'widgetId must be a string or null.');
        }
        if ($widgetId !== null && ! $content->hasWidget($widgetId)) {
            throw Refusal::notFound();
        }

        $event = $body->event ?? null;
        if (! $event instanceof stdClass) {
            throw Refusal::unprocessable('event', 'event must be a JSON object.');
        }

        $verb = $event->verb ?? null;
        if (! is_string($verb) || $verb === '' || mb_strlen($verb) > 100) {
            throw Refusal::unprocessable('event.verb', 'event.verb must be a non-empty string of at most 100 characters.');
        }

        $this->sink->record($learner, $content->id, $widgetId, $verb, AttemptRecord::encodeValue($event));
    }
}
