<?php

namespace WebNubs\Laravel\Validation\Envelope;

/**
 * The first fault in one container's `gates`, or null (ENVELOPE-035, ENVELOPE-043). Each
 * condition is checked in order: its shape (an object), its keys (exactly the four), its slot,
 * its observed slot, self-observation, its aspect, its value; then whether an earlier condition
 * already governs its slot. The port of `checkCondition`/`checkGates` in the viewer's
 * `src/gating.js`, codes included; the six shape codes cannot occur in a shape-valid document
 * but are checked all the same, since a host may be handed one that is not.
 */
final class GateFaults
{
    public const KEYS = ['slotId', 'observedSlotId', 'aspect', 'equals'];

    public const ASPECTS = ['attempted', 'responded', 'complete'];

    /**
     * @param  list<string>  $slotIds  the container's own slot ids, in slot order
     * @param  bool  $timed  the container's slots carry times (ENVELOPE-044), so each condition must
     *                       observe an earlier slot than it governs (ENVELOPE-046)
     */
    public static function of(string $containerWidgetId, array $slotIds, mixed $gates, string $pointer, bool $timed = false): ?EnvelopeFault
    {
        if ($gates === null) {
            return null;
        }
        $fault = fn (string $code, string $why) => new EnvelopeFault($code, $pointer, "The container \"{$containerWidgetId}\": {$why} No availability was decided (ENVELOPE-035).");

        if (! is_array($gates) || ! array_is_list($gates)) {
            return $fault('gates-not-an-array', 'its gates are not a list.');
        }

        $governed = [];
        foreach ($gates as $condition) {
            if (! is_object($condition)) {
                return $fault('gate-condition-not-an-object', 'a gating condition is not an object.');
            }
            foreach (array_keys(get_object_vars($condition)) as $key) {
                if (! in_array((string) $key, self::KEYS, true)) {
                    return $fault('gate-condition-key-not-in-the-grammar', "a gating condition carries \"{$key}\", which is not one of ".implode(', ', self::KEYS).'.');
                }
            }
            foreach (self::KEYS as $key) {
                if (! property_exists($condition, $key)) {
                    return $fault('gate-condition-key-missing', "a gating condition is missing \"{$key}\".");
                }
            }
            $slot = $condition->slotId;
            $observed = $condition->observedSlotId;
            if (! is_string($slot) || ! in_array($slot, $slotIds, true)) {
                return $fault('gate-slot-not-declared', 'a gating condition governs a slot this container does not declare.');
            }
            if (! is_string($observed) || ! in_array($observed, $slotIds, true)) {
                return $fault('gate-observed-slot-not-declared', 'a gating condition observes a slot this container does not declare.');
            }
            if ($slot === $observed) {
                return $fault('gate-slot-observes-itself', "the slot \"{$slot}\" is gated on its own state.");
            }
            if (! is_string($condition->aspect) || ! in_array($condition->aspect, self::ASPECTS, true)) {
                return $fault('gate-aspect-not-observable', 'a gating condition names an aspect that is not observable (CONTAINER-028).');
            }
            if (! is_bool($condition->equals)) {
                return $fault('gate-value-not-in-the-aspect-domain', 'a gating condition compares against a value that is not a boolean.');
            }
            if ($timed && array_search($observed, $slotIds, true) > array_search($slot, $slotIds, true)) {
                return new EnvelopeFault('gate-observes-later-slot', $pointer,
                    "The container \"{$containerWidgetId}\": the slot \"{$slot}\" waits on \"{$observed}\", which comes after it, "
                    .'and a learner cannot pass a locked slot on a timed container. No availability was decided (ENVELOPE-046).');
            }
            if (isset($governed[$slot])) {
                return $fault('gate-slot-conditioned-twice', "two gating conditions govern the slot \"{$slot}\".");
            }
            $governed[$slot] = true;
        }

        return null;
    }
}
