<?php

namespace WebNubs\Laravel\Validation\Envelope;

/**
 * Whether a content document's containers hold together: the structure faults of ENVELOPE-042,
 * then each container's gate fault (ENVELOPE-043), in entry order, then, when the caller says
 * where each module keeps its slot ids, the agreement faults of ENVELOPE-048. The verdict
 * `spec/cases/envelope/` defines. The document's shape is not checked here; a value with no
 * `widgets` list carries no relations and is valid. Never throws.
 */
final class EnvelopeCheck
{
    /**
     * @param  (callable(object): (list<array{pattern: string, containers: bool}>|null))|null  $slotFieldsFor
     *                                                                                               the slot fields of an entry's module (FORM-058), null when unknown
     */
    public function check(mixed $envelope, ?callable $slotFieldsFor = null): EnvelopeVerdict
    {
        $faults = StructureFaults::of($envelope);

        $widgets = is_object($envelope) && property_exists($envelope, 'widgets') ? $envelope->widgets : null;
        if (is_array($widgets) && array_is_list($widgets)) {
            foreach ($widgets as $index => $entry) {
                $slots = is_object($entry) && property_exists($entry, 'slots') ? $entry->slots : null;
                if (! is_array($slots) || ! array_is_list($slots)) {
                    continue;
                }
                $slotIds = [];
                foreach ($slots as $slot) {
                    if (is_object($slot) && property_exists($slot, 'slotId') && is_string($slot->slotId)) {
                        $slotIds[] = $slot->slotId;
                    }
                }
                $widgetId = property_exists($entry, 'widgetId') && is_string($entry->widgetId) ? $entry->widgetId : '';
                $gates = property_exists($entry, 'gates') ? $entry->gates : null;
                $fault = GateFaults::of($widgetId, $slotIds, $gates, "/widgets/{$index}/gates");
                if ($fault !== null) {
                    $faults[] = $fault;
                }
            }
        }

        if ($slotFieldsFor !== null) {
            array_push($faults, ...SlotAgreement::faults($envelope, $slotFieldsFor));
        }

        return new EnvelopeVerdict($faults === [], $faults);
    }
}
