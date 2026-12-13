<?php

namespace WebNubs\Laravel\Delivery\Content;

/**
 * Where published content comes from. The package binds nothing: the host says what an id means
 * and which envelope is live for it. Drafts are the host's business; this answers published
 * content only.
 */
interface ContentResolver
{
    /**
     * An id is 1 to 255 characters and holds no `/`: it is a segment of the state URL
     * (`state/{content}/{widget}`), and an encoded slash is decoded before routing. `PlayerPage`
     * refuses an id with a `/`.
     */
    public function find(string $contentId): ?PublishedContent;
}
