<?php

namespace WebNubs\Laravel\Validation\Envelope;

/**
 * The six structure faults of ENVELOPE-042, in document order: an entry's duplicate
 * `widgetId` before that entry's slot faults, and at most one fault per slot, the first of
 * duplicate-slot-id, dangling-slot, self-claim, container-claims-container, double-claim. A
 * slot reported with a code claims nothing. Identifiers compare code unit by code unit (`===`).
 * The port of `validateEnvelopeStructure` in `@webnubs/content-validate`.
 */
final class StructureFaults
{
    /** @return list<EnvelopeFault> */
    public static function of(mixed $envelope): array
    {
        $entries = is_object($envelope) && property_exists($envelope, 'widgets')
            && is_array($envelope->widgets) && array_is_list($envelope->widgets) ? $envelope->widgets : [];

        /** @var array<string, array{entry: mixed, index: int}> $byWidgetId */
        $byWidgetId = [];
        /** @var array<int, string> $duplicateAt */
        $duplicateAt = [];
        foreach ($entries as $index => $entry) {
            $widgetId = self::member($entry, 'widgetId');
            if (! is_string($widgetId) || $widgetId === '') {
                continue;
            }
            if (array_key_exists($widgetId, $byWidgetId)) {
                $duplicateAt[$index] = $widgetId;

                continue;
            }
            $byWidgetId[$widgetId] = ['entry' => $entry, 'index' => $index];
        }

        $faults = [];
        /** @var array<string, array{container: string, slot: string}> $claimedBy */
        $claimedBy = [];

        foreach ($entries as $index => $entry) {
            if (isset($duplicateAt[$index])) {
                $id = $duplicateAt[$index];
                $first = $byWidgetId[$id]['index'];
                $faults[] = new EnvelopeFault('duplicate-widget-id', "/widgets/{$index}/widgetId",
                    "Two entries carry the widgetId \"{$id}\": this one and the entry at index {$first}. "
                    .'A widgetId is unique within an envelope (ENVELOPE-007).');
            }

            $slots = self::member($entry, 'slots');
            if (! is_array($slots) || ! array_is_list($slots)) {
                continue;
            }
            $ownId = self::member($entry, 'widgetId');
            $container = self::text($ownId);

            /** @var array<string, int> $slotIdFirstAt */
            $slotIdFirstAt = [];
            foreach ($slots as $slotIndex => $slot) {
                $pointer = "/widgets/{$index}/slots/{$slotIndex}/childWidgetId";
                $rawSlotId = self::member($slot, 'slotId');
                $slotId = self::text($rawSlotId);
                $child = self::member($slot, 'childWidgetId');

                if (is_string($rawSlotId) && $rawSlotId !== '') {
                    if (array_key_exists($rawSlotId, $slotIdFirstAt)) {
                        $faults[] = new EnvelopeFault('duplicate-slot-id', "/widgets/{$index}/slots/{$slotIndex}/slotId",
                            "The container \"{$container}\" carries two slots named \"{$slotId}\": this one and the slot "
                            ."at index {$slotIdFirstAt[$rawSlotId]}. A slotId names one place in one container (ENVELOPE-031).");

                        continue;
                    }
                    $slotIdFirstAt[$rawSlotId] = $slotIndex;
                }

                $target = is_string($child) && $child !== '' ? ($byWidgetId[$child] ?? null) : null;
                if ($target === null) {
                    $faults[] = new EnvelopeFault('dangling-slot', $pointer,
                        "The container \"{$container}\" claims, in slot \"{$slotId}\", a child \"".self::text($child)
                        .'" that no entry carries (ENVELOPE-031).');

                    continue;
                }
                if ($child === $ownId) {
                    $faults[] = new EnvelopeFault('self-claim', $pointer,
                        "The container \"{$container}\" claims itself, in slot \"{$slotId}\" (ENVELOPE-031).");

                    continue;
                }
                $childSlots = self::member($target['entry'], 'slots');
                if (is_array($childSlots) && array_is_list($childSlots)) {
                    $faults[] = new EnvelopeFault('container-claims-container', $pointer,
                        "The container \"{$container}\" claims, in slot \"{$slotId}\", the container \"{$child}\". "
                        .'A container holds widgets, not containers (ENVELOPE-041).');

                    continue;
                }
                if (array_key_exists($child, $claimedBy)) {
                    $first = $claimedBy[$child];
                    $faults[] = new EnvelopeFault('double-claim', $pointer,
                        "The child \"{$child}\" is claimed twice: by \"{$first['container']}\" in slot \"{$first['slot']}\", "
                        ."and again by \"{$container}\" in slot \"{$slotId}\" (ENVELOPE-040).");

                    continue;
                }
                $claimedBy[$child] = ['container' => $container, 'slot' => $slotId];
            }
        }

        return $faults;
    }

    private static function member(mixed $source, string $key): mixed
    {
        return is_object($source) && property_exists($source, $key) ? $source->{$key} : null;
    }

    /** JavaScript's String() for the values a message names. */
    private static function text(mixed $value): string
    {
        return match (true) {
            is_string($value) => $value,
            $value === null => 'undefined',
            is_bool($value) => $value ? 'true' : 'false',
            is_int($value), is_float($value) => (string) $value,
            default => '[object Object]',
        };
    }
}
