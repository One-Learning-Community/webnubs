<?php

namespace WebNubs\Laravel\Delivery\Page;

use Illuminate\Http\Request;

/**
 * The page data of this request, made once per list of content ids. The head component and the
 * body component both ask for the same list; asking twice must not mint a second token per
 * placement. It also remembers whether the import map has been written, so one page carries one.
 * Bound scoped: one instance per request.
 */
final class PageRenders
{
    /** @var array<string, PlayerPageData> */
    private array $renders = [];

    private bool $mapWritten = false;

    public function __construct(private readonly PlayerPage $page) {}

    /** @param list<string> $contentIds */
    public function for(array $contentIds, Request $request): PlayerPageData
    {
        return $this->renders[json_encode($contentIds, JSON_THROW_ON_ERROR)] ??= $this->page->render($contentIds, $request);
    }

    /** True the first time it is asked, false after: the caller that gets true writes the map. */
    public function claimImportMap(): bool
    {
        $first = ! $this->mapWritten;
        $this->mapWritten = true;

        return $first;
    }
}
