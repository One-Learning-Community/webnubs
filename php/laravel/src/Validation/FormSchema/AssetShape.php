<?php

namespace WebNubs\Laravel\Validation\FormSchema;

use WebNubs\Laravel\Support\Pointer;

/**
 * FORM-064: the form of an `asset-ref` field's subschema. An asset field's value is an object:
 * `src`, and whichever of `alt`, `transcript`, `poster` and `tracks` the widget reads, each an
 * ordinary field in a fixed form.
 *
 * The port of `assetShapeProblems` in `@webnubs/form-schema`'s `src/asset-shape.js`;
 * `spec/cases/form-schema/asset-ref.json` holds the two to the same verdicts.
 */
final class AssetShape
{
    /** A member's name, the `type` it must have and the fields it may be drawn as. */
    private const MEMBERS = [
        'src' => ['string', ['url']],
        'alt' => ['string', ['string', 'text']],
        'transcript' => ['string', ['markdown']],
        'poster' => ['string', ['url']],
        'tracks' => ['array', ['repeat']],
    ];

    /** A caption track's members. `kind` is an enum, so it has no `type` to hold it to. */
    private const TRACK_MEMBERS = [
        'src' => ['string', ['url']],
        'lang' => ['string', ['string']],
        'label' => ['string', ['string']],
        'kind' => [null, ['enum']],
    ];

    public const TRACK_KINDS = ['captions', 'subtitles'];

    /** @return list<FormSchemaProblem> */
    public static function problems(object $schema, string $pointer): array
    {
        $out = self::heldTo($schema, $pointer, self::MEMBERS, ['src'], 'An asset field');

        $tracks = self::own(self::own($schema, 'properties'), 'tracks');
        if (! is_object($tracks)) {
            return $out;
        }

        $at = Pointer::append(Pointer::append(Pointer::append($pointer, 'properties'), 'tracks'), 'items');
        $items = self::own($tracks, 'items');
        if (! is_object($items)) {
            $out[] = new FormSchemaProblem('FORM-064', $at, 'tracks must have an items subschema describing one track (FORM-064).');

            return $out;
        }
        if (self::own(self::own($items, 'x-grout'), 'field') !== 'group') {
            $out[] = new FormSchemaProblem('FORM-064', Pointer::append(Pointer::append($at, 'x-grout'), 'field'),
                'A track must be drawn as "group" (FORM-064).');
        }
        array_push($out, ...self::heldTo($items, $at, self::TRACK_MEMBERS, ['src', 'lang'], 'A track'));

        $kind = self::own(self::own($items, 'properties'), 'kind');
        if (is_object($kind)) {
            $offered = self::own($kind, 'enum');
            // The type first: a value that is not a string cannot be compared as one.
            $good = is_array($offered) && array_is_list($offered) && $offered !== []
                && array_all($offered, fn ($value) => is_string($value) && in_array($value, self::TRACK_KINDS, true));
            if (! $good) {
                $out[] = new FormSchemaProblem('FORM-064', Pointer::append(Pointer::append(Pointer::append($at, 'properties'), 'kind'), 'enum'),
                    'A track\'s kind may offer only "captions" and "subtitles" (FORM-064).');
            }
        }

        return $out;
    }

    /**
     * An object subschema held to a member table: its type, that it requires what it must, and
     * that each property is a member in its form.
     *
     * @param  array<string, array{0: string|null, 1: list<string>}>  $table
     * @param  list<string>  $mustRequire
     * @return list<FormSchemaProblem>
     */
    private static function heldTo(object $schema, string $pointer, array $table, array $mustRequire, string $what): array
    {
        $out = [];
        $quoted = fn (array $names, string $glue) => implode($glue, array_map(fn ($name) => "\"{$name}\"", $names));

        if (self::own($schema, 'type') !== 'object') {
            $out[] = new FormSchemaProblem('FORM-064', Pointer::append($pointer, 'type'),
                "{$what} is an object, so its type must be \"object\" (FORM-064).");
        }
        $required = self::own($schema, 'required');
        $missing = array_values(array_filter($mustRequire, fn ($name) => ! is_array($required) || ! in_array($name, $required, true)));
        if ($missing !== []) {
            $out[] = new FormSchemaProblem('FORM-064', Pointer::append($pointer, 'required'),
                "{$what} must list ".$quoted($missing, ' and ').' in required (FORM-064).');
        }
        $properties = self::own($schema, 'properties');
        $declaresAll = is_object($properties)
            && array_filter($mustRequire, fn ($name) => ! property_exists($properties, $name)) === [];
        if (! $declaresAll) {
            $out[] = new FormSchemaProblem('FORM-064', Pointer::append($pointer, 'properties'),
                "{$what} must declare ".$quoted($mustRequire, ' and ').' in properties (FORM-064).');
        }
        if (! is_object($properties)) {
            return $out;
        }

        foreach (get_object_vars($properties) as $name => $member) {
            $name = (string) $name;
            $at = Pointer::append(Pointer::append($pointer, 'properties'), $name);
            if (! array_key_exists($name, $table)) {
                $out[] = new FormSchemaProblem('FORM-064', $at, json_encode($name).' is not a member '.lcfirst($what)
                    .' may have (FORM-064). The members are '.implode(', ', array_keys($table)).'.');

                continue;
            }
            [$type, $fields] = $table[$name];
            if ($type !== null && self::own($member, 'type') !== $type) {
                $out[] = new FormSchemaProblem('FORM-064', Pointer::append($at, 'type'), "\"{$name}\" must have type \"{$type}\" (FORM-064).");
            }
            if (! in_array(self::own(self::own($member, 'x-grout'), 'field'), $fields, true)) {
                $out[] = new FormSchemaProblem('FORM-064', Pointer::append(Pointer::append($at, 'x-grout'), 'field'),
                    "\"{$name}\" must be drawn as ".$quoted($fields, ' or ').' (FORM-064).');
            }
        }

        return $out;
    }

    private static function own(mixed $source, string $key): mixed
    {
        return is_object($source) && property_exists($source, $key) ? $source->{$key} : null;
    }
}
