<?php

namespace WebNubs\Laravel\Delivery\State;

use JsonException;

/**
 * The ONE canonical encoder and byte measure for a learner's whole-attempt record.
 *
 * The record an attempt holds is one JSON object, `{widgetId: value, ...}`, keys sorted, and
 * its size is its encoded UTF-8 byte length (`strlen`, never characters — STATE-008/-009).
 * The write path, the operator page and the framing pin all measure through this class, so
 * the figure an operator reads is the figure the store refused on (STATE-018).
 *
 * The browser adapter (packages/player/src/adapter.js) computes the same framing with
 * `TextEncoder` over `JSON.stringify`, and the framing pin test runs that file in `node` to
 * hold the two equal. The flags below are what make PHP write what `JSON.stringify` writes.
 *
 * VALUES ARE DECODED IN OBJECT MODE AND NEVER ASSOC. `json_decode($json, true)` — which is
 * what `$request->json()` and the array/json/collection casts use — turns `{}` into `[]` and
 * `{"0":"z"}` into `["z"]`, silently changing the shape of a learner's state.
 */
final class AttemptRecord
{
    /**
     * `JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE` is the brief's lock: `/` and non-ASCII
     * characters are written as `JSON.stringify` writes them.
     *
     * `JSON_UNESCAPED_LINE_TERMINATORS` is a measured addition. Without it PHP still writes
     * U+2028 and U+2029 as the 6-byte escapes backslash-u-2028 and backslash-u-2029 under
     * JSON_UNESCAPED_UNICODE,
     * where `JSON.stringify` writes the raw 3-byte character. Any widgetId or value carrying
     * either character would then measure 3 bytes larger per occurrence here than in the
     * browser, and the framing pin would fail on it.
     */
    public const FLAGS = JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_LINE_TERMINATORS | JSON_THROW_ON_ERROR;

    /** Matches `MAX_DEPTH` in packages/telemetry-scorm12/src/suspend.js. */
    public const MAX_DEPTH = 64;

    /**
     * Decode one value in object mode. Throws on bad JSON and on nesting past MAX_DEPTH.
     *
     * PHP's `$depth` counts the scalar level beneath the innermost container as a level of
     * its own (measured: depth 2 admits `[]` and refuses `[[]]`), so MAX_DEPTH containers
     * need MAX_DEPTH + 1. `$wrapperLevels` is for a caller decoding the value inside an
     * envelope such as `{"value": ...}`, whose own object must not eat the value's allowance.
     *
     * @throws JsonException
     */
    public static function decodeValue(string $json, int $wrapperLevels = 0): mixed
    {
        return json_decode($json, false, self::MAX_DEPTH + 1 + $wrapperLevels, JSON_THROW_ON_ERROR);
    }

    /** Encode one value canonically. */
    public static function encodeValue(mixed $value): string
    {
        return json_encode($value, self::FLAGS);
    }

    /**
     * What the record writes BEYOND its values' own bytes: `{` and `}`, each quoted key and
     * its colon, and a comma between adjacent entries.
     *
     * @param  iterable<string|int>  $widgetIds
     */
    public static function framingBytes(iterable $widgetIds): int
    {
        $total = 2;
        $count = 0;

        foreach ($widgetIds as $widgetId) {
            $total += strlen(json_encode((string) $widgetId, self::FLAGS)) + 1;
            $count++;
        }

        return $total + max(0, $count - 1);
    }

    /**
     * The record as stored text, from values already in canonical form.
     *
     * @param  array<string|int, string>  $canonicalByWidgetId
     */
    public static function encodeRecord(array $canonicalByWidgetId): string
    {
        ksort($canonicalByWidgetId, SORT_STRING);

        $entries = [];
        foreach ($canonicalByWidgetId as $widgetId => $canonical) {
            $entries[] = json_encode((string) $widgetId, self::FLAGS).':'.$canonical;
        }

        return '{'.implode(',', $entries).'}';
    }

    /**
     * The record's size in encoded bytes.
     *
     * @param  array<string|int, string>  $canonicalByWidgetId
     */
    public static function recordBytes(array $canonicalByWidgetId): int
    {
        return strlen(self::encodeRecord($canonicalByWidgetId));
    }

    /**
     * The whole attempt's size: the widgets' record plus, when there is one, the viewer's own
     * record, counted as one more entry keyed `host`. The key is for measuring only, never for
     * storing, so a widget that is itself called `host` cannot collide with it; it is counted
     * twice, as two entries are. The browser adapter's measureRecordFraming does the same.
     *
     * @param  array<string|int, string>  $canonicalByWidgetId
     */
    public static function attemptBytes(array $canonicalByWidgetId, ?string $hostCanonical): int
    {
        if ($hostCanonical === null) {
            return self::recordBytes($canonicalByWidgetId);
        }

        $values = strlen($hostCanonical);
        foreach ($canonicalByWidgetId as $canonical) {
            $values += strlen($canonical);
        }

        return $values + self::framingBytes([...array_map('strval', array_keys($canonicalByWidgetId)), 'host']);
    }
}
