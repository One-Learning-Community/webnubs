<?php

namespace WebNubs\Laravel\Delivery\Page;

use Illuminate\Support\Facades\Storage;

/**
 * Where the registry's public disk is served from: `webnubs.delivery.assets_url` when set (a CDN,
 * a mirror), otherwise the module disk's own URL for the module prefix. Widgets, the runtime and
 * the player all sit under it. Read from config on every call, so it is never stale.
 */
final class AssetsUrl
{
    /** The base, absolute, without a trailing slash. */
    public function base(): string
    {
        $configured = config('webnubs.delivery.assets_url');
        $base = is_string($configured) && $configured !== ''
            ? $configured
            : Storage::disk((string) config('webnubs.registry.module_disk'))->url(trim((string) config('webnubs.registry.module_prefix'), '/'));

        // A disk answers `/storage/grout` when it has no host of its own: root it at this app.
        if (str_starts_with($base, '/') && ! str_starts_with($base, '//')) {
            $base = rtrim(url('/'), '/').$base;
        }

        return rtrim($base, '/');
    }

    /** The base joined with a relative path by one `/`. `to('')` is the base with a trailing `/`. */
    public function to(string $relative): string
    {
        return $this->base().'/'.ltrim($relative, '/');
    }

    /** scheme://host[:port] of the base. */
    public function origin(): string
    {
        return self::originOf($this->base());
    }

    public static function originOf(string $url): string
    {
        $parts = parse_url($url);
        $port = isset($parts['port']) ? ":{$parts['port']}" : '';

        return ($parts['scheme'] ?? 'http').'://'.($parts['host'] ?? '').$port;
    }
}
