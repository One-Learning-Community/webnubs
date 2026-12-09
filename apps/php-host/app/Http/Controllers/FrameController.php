<?php

namespace App\Http\Controllers;

use App\Grout\Csp\CspNonce;
use App\Grout\State\StateStore;
use App\Grout\Viewer\HostAsset;
use App\Grout\Viewer\ImportMap;
use App\Grout\Viewer\Isolation;
use App\Grout\Viewer\ViewerConfiguration;
use App\Http\Middleware\GroutFrameContentSecurityPolicy;
use App\Models\ContentInstance;
use Illuminate\Contracts\View\View;

/**
 * The framed content page: the viewer and its widgets, in a sandboxed, opaque-origin document that
 * reaches this host only through the port grout-embed.js hands it. Its grout-data carries what the
 * viewer needs and what is not secret (the capacity the viewer reads synchronously), and never the
 * bearer token or the endpoints: those stay in the outer page.
 */
class FrameController extends Controller
{
    public function show(
        ContentInstance $content,
        ViewerConfiguration $viewer,
        ImportMap $importMap,
        CspNonce $nonce,
        HostAsset $assets,
        StateStore $store,
    ): View {
        abort_unless(Isolation::current() === Isolation::Frame, 404);

        return view('content.frame', [
            'content' => $content,
            'viewer' => [...$viewer->for($content), 'frame' => [
                'hostOrigin' => GroutFrameContentSecurityPolicy::hostOrigin(),
                'capacityBytes' => $store->capacityBytes(),
                'capacityProvenance' => $store->capacityProvenance(),
            ]],
            'importMap' => $importMap->forFrame(),
            'nonce' => $nonce->value(),
            'bootUrl' => $assets->url('frame-boot.js'),
            'bootIntegrity' => $assets->integrity('frame-boot.js'),
        ]);
    }
}
