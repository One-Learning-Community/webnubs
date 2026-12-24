<?php

namespace WebNubs\Laravel\Registry;

use JsonException;
use stdClass;

/**
 * The element manifest (`custom-elements.json`) of an installed widget: checked to be readable,
 * and read for the theming tokens it declares (MODULE-031, MODULE-032).
 *
 * It is no longer where the custom-field tag set comes from. That set is the descriptor's
 * `authoring.elements` (AUTHORING-004, MODULE-041), because the host registers a custom field's
 * class itself and a manifest never held a definition of one.
 */
final class ElementManifest
{
    /** The token syntaxes the specification knows (MODULE-031). */
    private const TOKEN_SYNTAXES = ['<color>', '<length>', '<time>', '<number>', '<family-name>#'];

    /**
     * Check that the bytes are an element manifest a host can read, and hand them back.
     *
     * @param  string  $json  the verified bytes
     * @param  string  $file  its source path, for the refusal
     * @param  string  $module  its module's logical path, for the refusal
     * @return string the same bytes
     *
     * @throws InstallRefused naming the file, MODULE-032 and the JSON pointer
     */
    public static function parse(string $json, string $file, string $module): string
    {
        $refuse = fn (string $pointer, string $message) => InstallRefused::atPointer($file, $module, 'MODULE-032', $pointer, $message);

        try {
            $root = json_decode($json, false, 64, JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            throw $refuse('', "not valid JSON: {$e->getMessage()}");
        }

        if (! $root instanceof stdClass) {
            throw $refuse('', 'an element manifest must be a JSON object');
        }
        if (! isset($root->modules) || ! is_array($root->modules)) {
            throw $refuse('', 'an element manifest must carry a "modules" array');
        }
        foreach ($root->modules as $i => $module) {
            if (! $module instanceof stdClass) {
                throw $refuse(InstallRefused::pointer('modules', $i), 'every module must be a JSON object');
            }
        }

        return $json;
    }

    /**
     * The theming tokens the manifest declares: each custom element's `cssProperties`, kept to
     * name, syntax and default, for names beginning `--` with a syntax the specification knows
     * (MODULE-031). Anything else is left out, never refused: a widget with no tokens a host
     * can use is still a widget. Called on bytes `parse` has already read.
     *
     * @param  string  $json  the verified bytes
     * @return list<array{name: string, syntax: string, default: string|null}>|null null when none
     */
    public static function tokens(string $json): ?array
    {
        $root = json_decode($json, true, 64);
        $tokens = [];
        foreach (is_array($root['modules'] ?? null) ? $root['modules'] : [] as $module) {
            foreach (is_array($module['declarations'] ?? null) ? $module['declarations'] : [] as $declaration) {
                if (($declaration['customElement'] ?? null) !== true || ! is_array($declaration['cssProperties'] ?? null)) {
                    continue;
                }
                foreach ($declaration['cssProperties'] as $property) {
                    $name = $property['name'] ?? null;
                    $syntax = $property['syntax'] ?? null;
                    if (! is_string($name) || ! str_starts_with($name, '--') || ! in_array($syntax, self::TOKEN_SYNTAXES, true)) {
                        continue;
                    }
                    $default = $property['default'] ?? null;
                    $token = ['name' => $name, 'syntax' => $syntax, 'default' => is_string($default) ? $default : null];
                    // What an authoring page shows, and the colour it is drawn on for the
                    // contrast warning (non-standard `on`, published by @webnubs/build-config).
                    foreach (['description', 'on'] as $member) {
                        if (is_string($property[$member] ?? null)) {
                            $token[$member] = $property[$member];
                        }
                    }
                    $tokens[$name] ??= $token;
                }
            }
        }

        return $tokens === [] ? null : array_values($tokens);
    }
}
