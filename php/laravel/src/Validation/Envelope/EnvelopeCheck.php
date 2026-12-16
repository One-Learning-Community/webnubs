<?php

namespace WebNubs\Laravel\Validation\Envelope;

/**
 * Whether a content document's containers hold together: the six structure faults of
 * ENVELOPE-042, then each container's gate fault (ENVELOPE-043), in entry order. The verdict
 * `spec/cases/envelope/` defines. The document's shape is not checked here; a value with no
 * `widgets` list carries no relations and is valid. Never throws.
 */
final class EnvelopeCheck
{
    public function check(mixed $envelope): EnvelopeVerdict
    {
        $faults = StructureFaults::of($envelope);

        $widgets = is_object($envelope) && property_exists($envelope, 'widgets') ? $envelope->widgets : null;
        if (is_array($widgets) && array_is_list($widgets)) {
            foreach ($widgets as $index => $entry) {
                $slots = is_object($entry) && property_exists($entry, 'slots') ? $entry->slots : null;
                if (! is_array($slots) || ! array_is_list($slots)) {
                    continue;
                }
                $timed = $slots !== [];
                $slotIds = [];
                foreach ($slots as $slot) {
                    $timed = $timed && is_object($slot) && property_exists($slot, 'at');
                    if (is_object($slot) && property_exists($slot, 'slotId') && is_string($slot->slotId)) {
                        $slotIds[] = $slot->slotId;
                    }
                }
                $widgetId = property_exists($entry, 'widgetId') && is_string($entry->widgetId) ? $entry->widgetId : '';
                $gates = property_exists($entry, 'gates') ? $entry->gates : null;
                $fault = GateFaults::of($widgetId, $slotIds, $gates, "/widgets/{$index}/gates", $timed);
                if ($fault !== null) {
                    $faults[] = $fault;
                }
            }
        }

        return new EnvelopeVerdict($faults === [], $faults);
    }
}
