<?php

namespace WebNubs\Laravel\Validation\Envelope;

use WebNubs\Laravel\Validation\SlotFields;

/**
 * ENVELOPE-048: a container's config and its entry's `slots` name the same slots, in the same
 * order. The port of content-validate's slot-agreement.js; the shared cases hold both to one
 * answer. The caller says where each module keeps its slot ids (FORM-058, the install record), so
 * nothing here reads a schema. Never throws.
 */
final class SlotAgreement
{
    public const CODES = ['slots-without-slot-field', 'config-slot-missing', 'config-slot-unknown', 'config-slot-repeated', 'slot-order'];

    /**
     * @param  callable(object): (list<array{pattern: string, containers: bool}>|null)  $slotFieldsFor  null skips the entry
     * @return list<EnvelopeFault>
     */
    public static function faults(mixed $envelope, callable $slotFieldsFor): array
    {
        $widgets = is_object($envelope) && property_exists($envelope, 'widgets') ? $envelope->widgets : null;
        if (! is_array($widgets) || ! array_is_list($widgets)) {
            return [];
        }
        $faults = [];
        foreach ($widgets as $index => $entry) {
            if (! is_object($entry)) {
                continue;
            }
            $slotFields = $slotFieldsFor($entry);
            if ($slotFields === null) {
                continue;
            }
            array_push($faults, ...self::entry($entry, $index, $slotFields));
        }

        return $faults;
    }

    /** @return list<EnvelopeFault> */
    private static function entry(object $entry, int $index, array $slotFields): array
    {
        $id = property_exists($entry, 'widgetId') && is_string($entry->widgetId) ? $entry->widgetId : '';
        $at = "/widgets/{$index}";
        $slots = property_exists($entry, 'slots') && is_array($entry->slots) && array_is_list($entry->slots) ? $entry->slots : [];

        if ($slotFields === []) {
            return property_exists($entry, 'slots')
                ? [new EnvelopeFault('slots-without-slot-field', "{$at}/slots",
                    "The entry \"{$id}\" carries slots, but its widget has no slot field to place them with, so none of them would be shown (ENVELOPE-048).")]
                : [];
        }

        $slotIds = array_map(fn (mixed $slot) => is_object($slot) && property_exists($slot, 'slotId') && is_string($slot->slotId) ? $slot->slotId : null, $slots);
        $inConfig = SlotFields::idsIn(property_exists($entry, 'config') ? $entry->config : null, $slotFields);
        $out = [];

        $configSet = array_fill_keys(array_column($inConfig, 'slotId'), true);
        foreach ($slotIds as $slotIndex => $slotId) {
            if ($slotId !== null && ! isset($configSet[$slotId])) {
                $out[] = new EnvelopeFault('config-slot-missing', "{$at}/slots/{$slotIndex}",
                    "The slot \"{$slotId}\" of \"{$id}\" is not placed anywhere in its settings, so its child would load and never be shown (ENVELOPE-048).");
            }
        }

        $entrySet = array_fill_keys(array_filter($slotIds, fn ($slotId) => $slotId !== null), true);
        $seen = [];
        foreach ($inConfig as ['slotId' => $slotId, 'pointer' => $pointer]) {
            if (isset($seen[$slotId])) {
                $out[] = new EnvelopeFault('config-slot-repeated', "{$at}/config{$pointer}",
                    "\"{$id}\" places the slot \"{$slotId}\" twice in its settings; a slot is placed once (ENVELOPE-048).");
            } elseif (! isset($entrySet[$slotId])) {
                $out[] = new EnvelopeFault('config-slot-unknown', "{$at}/config{$pointer}",
                    "\"{$id}\" places a slot \"{$slotId}\" its entry does not have, so that place would show nothing (ENVELOPE-048).");
            }
            $seen[$slotId] = true;
        }

        if ($out === [] && array_column($inConfig, 'slotId') !== $slotIds) {
            $out[] = new EnvelopeFault('slot-order', "{$at}/slots",
                "The slots of \"{$id}\" are listed in a different order from where its settings place them. "
                .'The order of slots is the order the container presents its children in (ENVELOPE-048).');
        }

        return $out;
    }
}
