<?php

namespace WebNubs\Laravel\Delivery\Page;

/**
 * The content security policy of a player page. Two entries in `script-src` are load-bearing and
 * unrelated:
 *
 *  - `blob:`: the viewer fetches a widget's bytes, digests them against the install record, and
 *    imports what it verified from a blob: URL built out of those same bytes. Without it nothing
 *    evaluates. See packages/viewer/README.md §1 for what this relaxation costs.
 *
 *  - the nonce: `<script type="importmap">` is an INLINE script. Without a nonce the browser
 *    silently drops the whole map, and every widget fails with "Failed to resolve module
 *    specifier 'lit'", which reads like a bundling fault in the widget (F-07). Never reach for
 *    'unsafe-inline': it would cover every inline script on the page.
 *
 * In frame mode the outer document runs no viewer and imports nothing from a blob: URL, so it drops
 * `blob:` and may frame only this host's own origin. The frame document has its own policy.
 *
 * When the assets are served from another origin (a CDN, a mirror) that origin is added wherever
 * the page or the frame loads from it: scripts, and the viewer's fetch of each widget's bytes.
 */
final class PlayerPolicy
{
    public function __construct(private readonly CspNonce $nonce, private readonly AssetsUrl $assets) {}

    /**
     * The player page's directives. `$mode` null follows the configured isolation; a host's editor
     * page, which runs the viewer inline whatever the learners' isolation is, passes Inline.
     *
     * @return array<string, list<string>>
     */
    public function directives(?Isolation $mode = null): array
    {
        $nonce = "'nonce-{$this->nonce->value()}'";
        $cdn = $this->crossOrigin();

        if (($mode ?? Isolation::current()) === Isolation::Frame) {
            return [
                'default-src' => ["'self'"],
                'script-src' => ["'self'", $nonce, ...$cdn],
                'style-src' => ["'self'", $nonce, ...$cdn],
                'img-src' => ["'self'", 'data:', ...$cdn],
                'connect-src' => ["'self'", ...$cdn],
                'frame-src' => [self::hostOrigin()],
            ];
        }

        // A widget that frames a provider's player (the video widget frames YouTube's) needs
        // that origin here. None by default: a host lists what its installed widgets frame.
        $frames = self::origins('frame_sources');
        $assets = self::origins('asset_sources');

        return [
            'default-src' => ["'self'"],
            'script-src' => ["'self'", 'blob:', $nonce, ...$cdn],
            'style-src' => ["'self'", $nonce],
            'img-src' => ["'self'", 'data:', ...$assets],
            // Without the key, media falls back to default-src, which is this host.
            ...($assets === [] ? [] : ['media-src' => ["'self'", ...$assets]]),
            'connect-src' => ["'self'", ...$cdn],
            ...($frames === [] ? [] : ['frame-src' => $frames]),
        ];
    }

    /**
     * The frame document's directives. `sandbox allow-scripts` repeats the iframe attribute, so the
     * document is sandboxed even when opened top-level or framed without it. The host origin is
     * written out rather than `'self'`: in an opaque-origin document what `'self'` matches is not
     * something to depend on across engines.
     *
     * @return array<string, list<string>>
     */
    public function frameDirectives(): array
    {
        $origin = self::hostOrigin();
        $nonce = "'nonce-{$this->nonce->value()}'";
        $cdn = $this->crossOrigin();
        $assets = self::origins('asset_sources');

        return [
            'sandbox' => ['allow-scripts'],
            'default-src' => ["'none'"],
            'script-src' => [$origin, 'blob:', $nonce, ...$cdn],
            'style-src' => [$origin, $nonce, ...$cdn],
            'img-src' => [$origin, 'data:', ...$cdn, ...$assets],
            // A recording plays from wherever an image loads from (the audio widget). The inline
            // page needs such a line only for asset_sources: its default-src is 'self'.
            'media-src' => [$origin, ...$cdn, ...$assets],
            'connect-src' => [$origin, ...$cdn],
            'base-uri' => ["'none'"],
            'form-action' => ["'none'"],
            'frame-ancestors' => [$origin],
        ];
    }

    /** @param array<string, list<string>> $directives */
    public function header(array $directives): string
    {
        return implode('; ', array_map(fn (string $name, array $values) => implode(' ', [$name, ...$values]), array_keys($directives), $directives));
    }

    /**
     * scheme://host[:port] of the URL generator's root: the same source as every route() and
     * url() the page and the frame carry. Not raw APP_URL, which can disagree with the scheme the
     * site is served on, and the origin here has to match those URLs exactly or the frame's policy
     * refuses its own modules.
     */
    public static function hostOrigin(): string
    {
        return AssetsUrl::originOf(url('/'));
    }

    /** @return list<string> the origins a host listed under `webnubs.delivery.<key>` */
    private static function origins(string $key): array
    {
        return array_values(array_filter((array) config("webnubs.delivery.{$key}", []), 'is_string'));
    }

    /** @return list<string> the assets' origin, when it is not this host's */
    private function crossOrigin(): array
    {
        $origin = $this->assets->origin();

        return $origin === self::hostOrigin() ? [] : [$origin];
    }
}
