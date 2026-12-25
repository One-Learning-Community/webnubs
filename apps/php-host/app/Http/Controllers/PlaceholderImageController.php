<?php

namespace App\Http\Controllers;

use Illuminate\Http\Response;

/**
 * `GET /placeholder/{width}x{height}`: a grey box with its size written on it, drawn here.
 *
 * WHY THIS HOST DRAWS ITS OWN. It has no media library, and the pages' policy takes images from
 * this host alone (`img-src 'self'`): an address at a placeholder service would not load.
 * Drawing it here needs no outbound request, and the attribution the author page records for it
 * (resources/studio/placeholder.js) is true, because the image is this host's own work.
 *
 * The only things that vary are two whole numbers, checked by the route and by `SIZE`, so
 * nothing a caller sends is written into the image as text.
 */
class PlaceholderImageController extends Controller
{
    /** The largest side, in pixels, this host will draw. */
    public const MAX_SIDE = 4000;

    public function __invoke(string $width, string $height): Response
    {
        $w = (int) $width;
        $h = (int) $height;
        abort_unless(self::drawable($w) && self::drawable($h), 404);

        $font = max(8, (int) round(min($w, $h) / 8));
        $svg = '<svg xmlns="http://www.w3.org/2000/svg" width="'.$w.'" height="'.$h.'" viewBox="0 0 '.$w.' '.$h.'" role="img">'
            .'<rect width="'.$w.'" height="'.$h.'" fill="#d7dbe0"/>'
            .'<path d="M0 0L'.$w.' '.$h.'M'.$w.' 0L0 '.$h.'" stroke="#b3bac3" stroke-width="1"/>'
            .'<text x="'.($w / 2).'" y="'.($h / 2).'" fill="#3d4651" font-family="sans-serif" font-size="'.$font.'"'
            .' text-anchor="middle" dominant-baseline="central">'.$w.' × '.$h.'</text>'
            .'</svg>';

        return response($svg, 200, [
            'Content-Type' => 'image/svg+xml',
            // One address is one image for good, so a browser may keep it.
            'Cache-Control' => 'public, max-age=31536000, immutable',
            'X-Content-Type-Options' => 'nosniff',
            // Opened on its own, an SVG is a document. This one may load and run nothing.
            'Content-Security-Policy' => "default-src 'none'",
        ]);
    }

    public static function drawable(int $side): bool
    {
        return $side >= 1 && $side <= self::MAX_SIDE;
    }
}
