<?php

// A `php -S` router for the frame-mode browser tests, run with public/ as the working directory.
// Laravel's own server.php, plus one thing: static files under /grout/ go out with
// Access-Control-Allow-Origin: *, as Herd's nginx serves them in frame mode (README, "Frame mode").
// A sandboxed frame's origin is opaque, so its module loads are cross-origin, and `php -S` cannot
// add a header to a file it serves itself, so this router reads the file out.

$publicPath = getcwd();
$uri = urldecode(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?? '');
$file = realpath($publicPath.$uri);

if ($uri !== '/' && $file !== false && is_file($file) && str_starts_with($file, $publicPath.'/')) {
    if (! str_starts_with($uri, '/grout/')) {
        return false;
    }
    header('Access-Control-Allow-Origin: *');
    header('Content-Type: '.(str_ends_with($file, '.js') ? 'text/javascript' : (mime_content_type($file) ?: 'application/octet-stream')));
    $bytes = file_get_contents($file);
    // The tamper cases (frame-mode.browser.mjs): a marker file naming a file under /grout/ makes
    // this router serve that file with bytes its import-map integrity does not describe.
    $marker = getenv('GROUT_TAMPER_MARKER');
    if (is_string($marker) && $marker !== '' && is_file($marker)
        && trim((string) file_get_contents($marker)) === basename($file)) {
        $bytes .= "\n/* tampered */\n";
    }
    echo $bytes;

    return true;
}

require_once $publicPath.'/index.php';
