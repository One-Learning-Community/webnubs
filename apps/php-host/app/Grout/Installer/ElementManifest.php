<?php

namespace App\Grout\Installer;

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
}
