<?php

namespace WebNubs\Laravel\Validation\Fields;

/**
 * An `asset-ref` field: an object (FORM-024) whose `src` has an attribution record in the
 * content envelope's `metadata.assets`, an entry whose `source` is exactly that URL (FORM-025).
 *
 * `src` is a `url` field in its own right (FORM-064), reached through `properties`, so a `src`
 * that is not a permitted URL is reported there, once, and this check says nothing about it.
 * The port of `checkAssetRef` in `@webnubs/content-validate`.
 */
final class AssetRefCheck
{
    /** @return array{0: string, 1: string}|null null when allowed, otherwise where under the value and why not */
    public static function check(mixed $value, ?object $metadata): ?array
    {
        if (! is_object($value)) {
            return ['', 'An asset is an object with a "src" and the details that come with it, such as '
                .'{"src": "https://…"}. This is not an object.'];
        }

        $src = property_exists($value, 'src') ? $value->src : null;
        if (UrlCheck::check($src) !== null) {
            return null;
        }

        $assets = $metadata !== null && property_exists($metadata, 'assets') ? $metadata->assets : null;
        if (is_array($assets)) {
            foreach ($assets as $entry) {
                if (is_object($entry) && property_exists($entry, 'source') && $entry->source === $src) {
                    return null;
                }
            }
        }

        return ['/src', 'No entry in the content envelope\'s metadata.assets has a "source" equal to this URL, '
            .'so this asset has no attribution record.'];
    }
}
