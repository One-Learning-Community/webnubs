<?php

namespace WebNubs\Laravel\Authoring;

use WebNubs\Laravel\Support\Pointer;

/**
 * What one entry of a document's `widgets` has to look like by itself: its keys, its id, its
 * settings version, its theme values and, for a container, its slots and choices. Nothing is looked
 * up here, and how entries relate to one another is EnvelopeCheck's.
 */
final class EntryShape
{
    /** Every key an entry may carry (ENVELOPE-028). */
    public const ENTRY_KEYS = ['widgetId', 'module', 'config', 'configVersion', 'slots', 'aggregationPolicy', 'unattemptedChildPolicy', 'gates', 'tokens'];

    /** A slot's keys, exactly (ENVELOPE-031, ENVELOPE-032). */
    public const SLOT_KEYS = ['slotId', 'childWidgetId', 'label'];

    /**
     * The scoring choices an author has: CONTAINER-008's set less `weighted`, which nothing authors
     * a weight for and which the viewer refuses in place of the whole container.
     */
    public const AGGREGATION_POLICIES = ['mean', 'all-or-nothing', 'best-of'];

    /** ENVELOPE-034's set. */
    public const UNATTEMPTED_POLICIES = ['exclude-from-denominator', 'count-as-zero'];

    /** Keys that mean nothing on an entry without `slots`. */
    private const CONTAINER_KEYS = ['aggregationPolicy', 'unattemptedChildPolicy', 'gates'];

    /** Keys that name a position, which ENVELOPE-027 forbids anywhere. */
    private const POSITION_KEYS = ['order', 'index', 'position'];

    /** C0 and C1 controls, and the two Unicode line and paragraph separators. */
    private const CONTROL = '/[\x{0000}-\x{001F}\x{007F}-\x{009F}\x{2028}\x{2029}]/u';

    /** @return list<DocumentProblem> */
    public static function problems(object $entry, int $index): array
    {
        $entry = get_object_vars($entry);
        $at = "/widgets/{$index}";
        $widgetId = is_string($entry['widgetId'] ?? null) && $entry['widgetId'] !== '' ? $entry['widgetId'] : null;
        $problems = [];
        $add = function (string $rule, string $pointer, string $message) use (&$problems, $widgetId): void {
            $problems[] = new DocumentProblem($rule, $pointer, $message, $widgetId);
        };

        foreach (array_keys($entry) as $key) {
            if (! in_array((string) $key, self::ENTRY_KEYS, true)) {
                $add('ENVELOPE-028', Pointer::append($at, $key), self::unknownKey((string) $key, 'A widget'));
            }
        }
        if ($widgetId === null) {
            $add('ENVELOPE-007', "{$at}/widgetId", 'This widget has no id. Every widget needs one.');
        }
        if (! array_key_exists('config', $entry) || ! is_int($entry['configVersion'] ?? null) || $entry['configVersion'] < 1) {
            $add('ENVELOPE-029', "{$at}/configVersion", 'This widget needs its settings and the version of them it was made with.');
        } elseif (! is_object($entry['config'])) {
            $add('document:config-not-an-object', "{$at}/config", 'This widget\'s settings are not an object. An empty object that was sent as an empty list looks like this.');
        }
        // `[]` too: it is what an empty object becomes when an app decodes to arrays and encodes again.
        if (array_key_exists('tokens', $entry) && ! (is_object($entry['tokens']) && ThemeValues::valid($entry['tokens']))) {
            $add('ENVELOPE-036', "{$at}/tokens", 'A widget\'s theme values are names starting with -- and text of at most 128 characters.');
        }

        if (array_key_exists('slots', $entry)) {
            self::container($entry, $at, $add);
        } else {
            foreach (self::CONTAINER_KEYS as $key) {
                if (array_key_exists($key, $entry)) {
                    $add('document:container-keys-without-slots', "{$at}/{$key}", "\"{$key}\" belongs to a widget that holds others, and this one holds none.");
                }
            }
        }

        return $problems;
    }

    /**
     * @param  array<string, mixed>  $entry
     * @param  callable(string, string, string): void  $add
     */
    private static function container(array $entry, string $at, callable $add): void
    {
        $slots = $entry['slots'];
        if (! is_array($slots)) {
            $add('ENVELOPE-031', "{$at}/slots", 'The widgets this one holds have to be a list, in the order it shows them.');
        } else {
            foreach ($slots as $n => $slot) {
                self::slot($slot, "{$at}/slots/{$n}", $add);
            }
        }

        $aggregation = $entry['aggregationPolicy'] ?? null;
        if ($aggregation === 'weighted') {
            $add('CONTAINER-008', "{$at}/aggregationPolicy", 'Weighted scoring needs a weight for each widget, which cannot be set yet. Choose another kind of scoring.');
        } elseif (! in_array($aggregation, self::AGGREGATION_POLICIES, true)) {
            $add('ENVELOPE-033', "{$at}/aggregationPolicy", 'Choose how this widget scores the ones it holds: the average, all must be right, or the best one.');
        }
        if (! in_array($entry['unattemptedChildPolicy'] ?? null, self::UNATTEMPTED_POLICIES, true)) {
            $add('ENVELOPE-034', "{$at}/unattemptedChildPolicy", 'Choose what happens to skipped widgets: leave them out of the score, or count them as zero.');
        }
        if (array_key_exists('gates', $entry) && ! is_array($entry['gates'])) {
            $add('ENVELOPE-035', "{$at}/gates", 'The conditions for moving on have to be a list.');
        }
    }

    /** @param callable(string, string, string): void $add */
    private static function slot(mixed $slot, string $at, callable $add): void
    {
        if (! is_object($slot)) {
            $add('ENVELOPE-031', $at, 'Each place in this widget needs an id, the widget it holds and a label.');

            return;
        }
        foreach (array_keys(get_object_vars($slot)) as $key) {
            if (! in_array((string) $key, self::SLOT_KEYS, true)) {
                $add('ENVELOPE-028', Pointer::append($at, $key), self::unknownKey((string) $key, 'A place in this widget'));
            }
        }
        if (! is_string($slot->slotId ?? null) || $slot->slotId === '') {
            $add('ENVELOPE-031', "{$at}/slotId", 'This place has no id. Every place needs one.');
        }
        if (! is_string($slot->childWidgetId ?? null) || $slot->childWidgetId === '') {
            $add('ENVELOPE-031', "{$at}/childWidgetId", 'Choose the widget this place holds.');
        }

        $label = $slot->label ?? null;
        if (! is_string($label) || trim($label) === '') {
            $add('ENVELOPE-032', "{$at}/label", 'Give this widget a label. It is the name a learner sees for it.');
        } elseif (preg_match(self::CONTROL, $label) !== 0) {
            $add('ENVELOPE-032', "{$at}/label", 'This label has a line break or a hidden character in it. Use plain text.');
        }
    }

    private static function unknownKey(string $key, string $where): string
    {
        return in_array(strtolower($key), self::POSITION_KEYS, true)
            ? "{$where} cannot carry \"{$key}\". Order comes from the list itself."
            : "{$where} cannot carry \"{$key}\", which is not part of the format.";
    }
}
