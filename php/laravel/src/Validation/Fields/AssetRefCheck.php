<?php

namespace WebNubs\Laravel\Validation\Fields;

/**
 * An `asset-ref` field: a permitted URL (FORM-024), and an attribution record in the content
 * envelope's `metadata.assets` whose `source` is exactly that URL (FORM-025). The scheme is
 * checked first, so a value that is not a permitted URL is reported as that, once.
 */
final class AssetRefCheck
{
    /** @return string|null null when allowed, otherwise why not */
    public static function check(mixed $value, ?object $metadata): ?string
    {
        $scheme = UrlCheck::check($value);
        if ($scheme !== null) {
            return $scheme;
        }

        $assets = $metadata !== null && property_exists($metadata, 'assets') ? $metadata->assets : null;
        if (is_array($assets)) {
            foreach ($assets as $entry) {
                if (is_object($entry) && property_exists($entry, 'source') && $entry->source === $value) {
                    return null;
                }
            }
        }

        return 'No entry in the content envelope\'s metadata.assets has a "source" equal to this URL, '
            .'so this asset has no attribution record.';
    }
}
