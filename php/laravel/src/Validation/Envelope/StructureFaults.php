<?php

namespace WebNubs\Laravel\Validation\Envelope;

/**
 * The six structure faults of ENVELOPE-042, in document order: an entry's duplicate
 * `widgetId` before that entry's slot faults, and at most one fault per slot, the first of
 * duplicate-slot-id, dangling-slot, self-claim, double-claim; then a claim-cycle fault on every
 * surviving claim that lies on a cycle (ENVELOPE-047). A slot reported with a code claims nothing. Identifiers compare code unit by code unit (`===`).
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
        /** @var array<string, array{container: string, slot: string, index: int, slotIndex: int}> $claimedBy */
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
                if (array_key_exists($child, $claimedBy)) {
                    $first = $claimedBy[$child];
                    $faults[] = new EnvelopeFault('double-claim', $pointer,
                        "The child \"{$child}\" is claimed twice: by \"{$first['container']}\" in slot \"{$first['slot']}\", "
                        ."and again by \"{$container}\" in slot \"{$slotId}\" (ENVELOPE-040).");

                    continue;
                }
                $claimedBy[$child] = ['container' => $container, 'slot' => $slotId, 'index' => $index, 'slotIndex' => $slotIndex];
            }

            $timeFault = self::slotTimeFault($slots, $index, $container);
            if ($timeFault !== null) {
                $faults[] = $timeFault;
            }
        }

        return [...$faults, ...self::cycleFaults($claimedBy)];
    }

    /**
     * ENVELOPE-047: one claim-cycle fault per surviving claim on a cycle, in document order.
     * Every entry has at most one surviving claimant, so following claimants upward either
     * reaches the top level or loops; a loop is always rootless. The port of `cycleFaults` in
     * content-validate's `envelope-structure.js`.
     *
     * @param  array<string, array{container: string, slot: string, index: int, slotIndex: int}>  $claimedBy
     * @return list<EnvelopeFault>
     */
    private static function cycleFaults(array $claimedBy): array
    {
        $settled = [];
        $onCycle = [];
        foreach (array_keys($claimedBy) as $start) {
            $start = (string) $start;
            $path = [];
            $current = $start;
            while (array_key_exists($current, $claimedBy) && ! isset($settled[$current]) && ! in_array($current, $path, true)) {
                $path[] = $current;
                $current = $claimedBy[$current]['container'];
            }
            $loopAt = array_search($current, $path, true);
            if ($loopAt !== false) {
                foreach (array_slice($path, $loopAt) as $member) {
                    $onCycle[$member] = true;
                }
            }
            foreach ($path as $visited) {
                $settled[$visited] = true;
            }
        }

        $claims = [];
        foreach (array_keys($onCycle) as $child) {
            $claims[] = ['child' => (string) $child, ...$claimedBy[$child]];
        }
        usort($claims, fn (array $x, array $y) => [$x['index'], $x['slotIndex']] <=> [$y['index'], $y['slotIndex']]);

        return array_map(fn (array $claim) => new EnvelopeFault('claim-cycle',
            "/widgets/{$claim['index']}/slots/{$claim['slotIndex']}/childWidgetId",
            "The container \"{$claim['container']}\" claims, in slot \"{$claim['slot']}\", the entry \"{$claim['child']}\", "
            .'and following the claims upward returns to it: these containers hold one another in a ring, '
            .'so none of them is on the page (ENVELOPE-047).'), $claims);
    }

    /**
     * ENVELOPE-045: a slot's time is on every slot of an entry or on none, and never earlier
     * than the slot before it. At most one fault per entry. The port of `slotTimeFault` in
     * content-validate's `envelope-structure.js`; only presence is judged here, shape is the
     * schema's.
     *
     * @param  list<mixed>  $slots
     */
    private static function slotTimeFault(array $slots, int $index, string $container): ?EnvelopeFault
    {
        $timed = array_map(fn (mixed $slot) => is_object($slot) && property_exists($slot, 'at'), $slots);
        if (! in_array(true, $timed, true)) {
            return null;
        }
        $untimedAt = array_search(false, $timed, true);
        if ($untimedAt !== false) {
            return new EnvelopeFault('slot-time-incomplete', "/widgets/{$index}/slots/{$untimedAt}",
                "The container \"{$container}\" gives some of its slots a time and not the slot at index {$untimedAt}. "
                .'A time goes on every slot or on none (ENVELOPE-045).');
        }
        for ($at = 1; $at < count($slots); $at++) {
            $before = $slots[$at - 1]->at;
            $here = $slots[$at]->at;
            if ((is_int($before) || is_float($before)) && (is_int($here) || is_float($here)) && $here < $before) {
                return new EnvelopeFault('slot-time-out-of-order', "/widgets/{$index}/slots/{$at}/at",
                    "The container \"{$container}\" places the slot at index {$at} at {$here} seconds, before the slot "
                    ."ahead of it at {$before}. Slot order and time order must agree (ENVELOPE-045).");
            }
        }

        return null;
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
