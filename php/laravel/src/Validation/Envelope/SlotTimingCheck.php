<?php

namespace WebNubs\Laravel\Validation\Envelope;

use WebNubs\Laravel\Delivery\Content\ModuleResolver;

/**
 * MODULE-040 at authoring time: whether each container's slots match how its installed module
 * presents them. A module that declares `slotTiming: "timeline"` needs a time on every slot; any
 * other module can't take one. A host refuses either mismatch before it saves or publishes.
 *
 * EnvelopeCheck reads the document alone, so it cannot make this check: it needs the installed
 * module's descriptor. A container whose module is not installed is skipped here, since there is
 * nothing to compare against; a host refuses that entry for its own reason. The specification
 * names no fault code for MODULE-040, so the two codes are this package's own. Never throws.
 */
final class SlotTimingCheck
{
    public function __construct(private ModuleResolver $modules) {}

    /** @return list<EnvelopeFault> */
    public function check(mixed $envelope): array
    {
        $widgets = is_object($envelope) && property_exists($envelope, 'widgets') ? $envelope->widgets : null;
        if (! is_array($widgets) || ! array_is_list($widgets)) {
            return [];
        }

        $faults = [];
        foreach ($widgets as $index => $entry) {
            $entry = is_array($entry) ? (object) $entry : $entry;
            if (! is_object($entry) || ! property_exists($entry, 'slots')) {
                continue;
            }
            $module = $this->modules->resolve($entry->module ?? null);
            if ($module === null) {
                continue;
            }
            array_push($faults, ...self::slotFaults($module->slot_timing === 'timeline', $entry->slots, "/widgets/{$index}/slots"));
        }

        return $faults;
    }

    /**
     * One container's mismatches, given whether its module is timed.
     *
     * @return list<EnvelopeFault>
     */
    public static function slotFaults(bool $timed, mixed $slots, string $pointer): array
    {
        if (! is_array($slots) || ! array_is_list($slots)) {
            return [];
        }

        $faults = [];
        foreach ($slots as $n => $slot) {
            $slot = is_array($slot) ? (object) $slot : $slot;
            if (! is_object($slot)) {
                continue;
            }
            $hasTime = property_exists($slot, 'at');
            if ($timed && ! $hasTime) {
                $faults[] = new EnvelopeFault('slot-time-missing', "{$pointer}/{$n}",
                    'This container plays its slots on a timeline, so every slot needs a time (MODULE-040).');
            } elseif (! $timed && $hasTime) {
                $faults[] = new EnvelopeFault('slot-time-on-steps', "{$pointer}/{$n}/at",
                    'This container does not play its slots on a timeline, so a slot cannot carry a time (MODULE-040).');
            }
        }

        return $faults;
    }
}
