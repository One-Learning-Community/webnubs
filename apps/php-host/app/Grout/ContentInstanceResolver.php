<?php

namespace App\Grout;

use App\Models\ContentInstance;
use WebNubs\Laravel\Delivery\Content\ContentResolver;
use WebNubs\Laravel\Delivery\Content\PublishedContent;

/**
 * What a content id means in this host: a ContentInstance's `public_id`, and the envelope live for
 * it is its PUBLISHED `widgets` at its `schema_version`. A composition draft is never delivered.
 *
 * ContentInstance's global scope applies, so a conformance instance is not found unless the
 * conformance gate is on, and every endpoint that asks answers as for content that does not exist.
 */
final class ContentInstanceResolver implements ContentResolver
{
    public function find(string $contentId): ?PublishedContent
    {
        $content = ContentInstance::where('public_id', $contentId)->first();

        return $content === null ? null : self::published($content);
    }

    /** The package's view of an instance: its published envelope, in object mode, and its title. */
    public static function published(ContentInstance $content): PublishedContent
    {
        return new PublishedContent($content->public_id, (object) [
            'schemaVersion' => $content->schema_version,
            'contentInstanceId' => $content->public_id,
            // Each entry shallow-cast: the values beneath are what the cast decoded (a `{}` stays a stdClass).
            'widgets' => array_map(fn (array $entry) => (object) $entry, $content->widgets),
        ], $content->title);
    }
}
