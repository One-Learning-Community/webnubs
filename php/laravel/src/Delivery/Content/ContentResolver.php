<?php

namespace WebNubs\Laravel\Delivery\Content;

/**
 * Where published content comes from. The package binds nothing: the host says what an id means
 * and which envelope is live for it. Drafts are the host's business; this answers published
 * content only.
 */
interface ContentResolver
{
    public function find(string $contentId): ?PublishedContent;
}
