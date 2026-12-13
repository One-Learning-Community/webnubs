<?php

namespace Tests\Delivery\Fixtures;

use WebNubs\Laravel\Delivery\Content\ContentResolver;
use WebNubs\Laravel\Delivery\Content\PublishedContent;

/** A host's ContentResolver for tests: content ids to widget ids, nothing else. */
final class ArrayContentResolver implements ContentResolver
{
    /** @param array<string, list<string>> $widgets content id => the widget ids its envelope names */
    public function __construct(private readonly array $widgets) {}

    public function find(string $contentId): ?PublishedContent
    {
        if (! array_key_exists($contentId, $this->widgets)) {
            return null;
        }

        return new PublishedContent($contentId, (object) [
            'widgets' => array_map(
                fn (string $id) => (object) ['widgetId' => $id, 'module' => 'widgets/x.js', 'configVersion' => 1, 'config' => (object) []],
                $this->widgets[$contentId],
            ),
        ]);
    }
}
