<?php

namespace WebNubs\Laravel\Delivery\Http\Controllers;

use Illuminate\Contracts\View\View;
use Illuminate\Support\Facades\Log;
use InvalidArgumentException;
use WebNubs\Laravel\Delivery\Page\ConfigVersionMismatch;
use WebNubs\Laravel\Delivery\Page\Isolation;
use WebNubs\Laravel\Delivery\Page\ModuleNotInstalled;
use WebNubs\Laravel\Delivery\Page\PlayerPage;

/**
 * GET /{prefix}/frame/{content}: the framed content page. 404 unless isolation is `frame`, for an
 * id the ContentResolver does not know, and for content the player would refuse (the outer page
 * has already said why, in its own status line).
 */
final class FrameController
{
    public function show(string $content, PlayerPage $page): View
    {
        abort_unless(Isolation::current() === Isolation::Frame, 404);

        try {
            $frame = $page->frame($content);
        } catch (InvalidArgumentException) {
            abort(404);
        } catch (ModuleNotInstalled|ConfigVersionMismatch $refusal) {
            Log::info("webnubs: frame for content \"{$content}\" not served: {$refusal->getMessage()}");
            abort(404);
        }

        $block = $frame['block'];

        return view('webnubs::frame', [
            'title' => $frame['title'],
            'json' => json_encode($block, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP),
            'frame' => $frame,
        ]);
    }
}
