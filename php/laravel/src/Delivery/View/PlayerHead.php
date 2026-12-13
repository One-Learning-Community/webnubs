<?php

namespace WebNubs\Laravel\Delivery\View;

use Illuminate\Contracts\View\View;
use Illuminate\View\Component;
use WebNubs\Laravel\Delivery\Page\PageRenders;

/** `<x-webnubs::player-head :contents="[...]" />`: the import map, for a layout's `<head>`. */
final class PlayerHead extends Component
{
    /** @param list<string> $contents */
    public function __construct(public array $contents) {}

    public function render(): View
    {
        $renders = app(PageRenders::class);
        $data = $renders->for(array_values($this->contents), request());

        return view('webnubs::components.player-head', [
            'data' => $data,
            'withMap' => $renders->claimImportMap(),
        ]);
    }
}
