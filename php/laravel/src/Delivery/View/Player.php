<?php

namespace WebNubs\Laravel\Delivery\View;

use Illuminate\Contracts\View\View;
use Illuminate\View\Component;
use WebNubs\Laravel\Delivery\Page\PageRenders;
use WebNubs\Laravel\Delivery\Page\PlayerPageData;

/**
 * `<x-webnubs::player :contents="['id-a', 'id-b']" />`: the placements and the boot script. When no
 * `player-head` has written the import map, this writes it first (an import map is valid in the
 * body while it precedes the first module script).
 */
final class Player extends Component
{
    /** @param list<string> $contents */
    public function __construct(public array $contents) {}

    public function render(): View
    {
        $renders = app(PageRenders::class);
        $data = $renders->for(array_values($this->contents), request());

        return view('webnubs::components.player', [
            'data' => $data,
            'withMap' => $renders->claimImportMap(),
        ]);
    }
}
