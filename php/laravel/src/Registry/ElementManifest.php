<?php

namespace WebNubs\Laravel\Registry;

use JsonException;
use stdClass;

/**
 * AUTHORING-004: the custom-field tag set is derived from the installed widget bundle's element
 * manifest (`custom-elements.json`), which the install manifest's content hashes cover.
 *
 * WHICH ENTRIES FORM THE SET. The spec says only "derived from the installed widget bundle's
 * element manifest" (12-authoring-channel.md §2). This takes the elements the bundle ITSELF
 * registers, which AUTHORING-005 describes as "registered as a consequence of loading the
 * installed widget bundle". In the Custom Elements Manifest schema those are the
 * `custom-element-definition` exports.
 *
 * A declaration's `tagName` is NOT a registration. Every sample widget's own class carries
 * `customElement: true` and a `tagName`, but the host registers that element under a name of its
 * own choosing (MODULE-016), so it is not a name a custom field can resolve to.
 *
 * The name rule mirrors the studio's `isCustomElementName`
 * (packages/studio-editor/src/custom-field/registry.js): `^[a-z][a-z0-9._]*-[a-z0-9._-]*$`,
 * minus the eight reserved hyphenated names. A definition that fails it is REFUSED, not
 * dropped: it is the administrator-legible packaging fault AUTHORING-009 describes. Downstream,
 * the set is joined to the studio as `customFieldTags` (CUSTOM_FIELD_TAGS_KEY).
 */
final class ElementManifest
{
    private const NAME = '/^[a-z][a-z0-9._]*-[a-z0-9._-]*$/D';

    /** The token syntaxes the specification knows (MODULE-031). */
    private const TOKEN_SYNTAXES = ['<color>', '<length>', '<time>', '<number>', '<family-name>#'];

    private const RESERVED = [
        'annotation-xml', 'color-profile', 'font-face', 'font-face-src',
        'font-face-uri', 'font-face-format', 'font-face-name', 'missing-glyph',
    ];

    /**
     * @param  string  $json  the verified bytes
     * @param  string  $file  its source path, for the refusal
     * @param  string  $module  its module's logical path, for the refusal
     * @return list<string> the tag names, sorted and unique
     *
     * @throws InstallRefused naming the file, AUTHORING-004 and the JSON pointer
     */
    public static function customFieldTags(string $json, string $file, string $module): array
    {
        $refuse = fn (string $pointer, string $message) => InstallRefused::atPointer($file, $module, 'AUTHORING-004', $pointer, $message);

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

        $tags = [];
        foreach ($root->modules as $i => $module) {
            if (! $module instanceof stdClass) {
                throw $refuse(InstallRefused::pointer('modules', $i), 'every module must be a JSON object');
            }
            if (! isset($module->exports)) {
                continue;
            }
            if (! is_array($module->exports)) {
                throw $refuse(InstallRefused::pointer('modules', $i, 'exports'), '"exports" must be an array');
            }

            foreach ($module->exports as $j => $export) {
                if (! $export instanceof stdClass || ($export->kind ?? null) !== 'custom-element-definition') {
                    continue;
                }

                $name = $export->name ?? null;
                if (! is_string($name) || preg_match(self::NAME, $name) !== 1 || in_array($name, self::RESERVED, true)) {
                    throw $refuse(
                        InstallRefused::pointer('modules', $i, 'exports', $j, 'name'),
                        (is_string($name) ? "\"{$name}\"" : 'the name').' is not a valid custom element name: it needs a '
                        .'lowercase first letter and a hyphen, and must not be a reserved name such as font-face',
                    );
                }
                $tags[] = $name;
            }
        }

        $tags = array_values(array_unique($tags));
        sort($tags);

        return $tags;
    }

    /**
     * The theming tokens the manifest declares: each custom element's `cssProperties`, kept to
     * name, syntax and default, for names beginning `--` with a syntax the specification knows
     * (MODULE-031). Anything else is left out, never refused: a widget with no tokens a host
     * can use is still a widget. Called on bytes `customFieldTags` has already parsed.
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
