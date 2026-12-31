<?php

namespace WebNubs\Laravel\Delivery\View;

use Illuminate\Contracts\View\View;
use Illuminate\View\Component;
use WebNubs\Laravel\Delivery\Page\CspNonce;
use WebNubs\Laravel\Delivery\Page\RuntimeImportMap;

/**
 * `<x-webnubs::editor-head />`: the import map an editor page's preview runs on, for the page's
 * `<head>`, before any module script. It shows no content of its own, so it needs neither a
 * ContentResolver nor a LearnerResolver.
 */
final class EditorHead extends Component
{
    public function render(): View
    {
        return view('webnubs::components.editor-head', [
            'importMap' => app(RuntimeImportMap::class)->forPage(),
            'nonce' => app(CspNonce::class)->value(),
        ]);
    }
}
