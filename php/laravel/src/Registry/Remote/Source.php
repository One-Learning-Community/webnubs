<?php

namespace WebNubs\Laravel\Registry\Remote;

/**
 * A registry the host talks to: its URL (no trailing slash), an optional bearer token, and any
 * extra hosts its tarballs may be served from. The token goes only to this URL's own origin.
 */
final readonly class Source
{
    /** @param list<string> $tarballHosts */
    public function __construct(public string $url, public ?string $token = null, public array $tarballHosts = []) {}

    /** `scheme://host[:port]`, the unit a token is tied to. */
    public function origin(): string
    {
        return self::originOf($this->url);
    }

    public function host(): string
    {
        return strtolower((string) (parse_url($this->url, PHP_URL_HOST) ?? ''));
    }

    public static function originOf(string $url): string
    {
        $parts = parse_url($url);
        $port = isset($parts['port']) ? ':'.$parts['port'] : '';

        return strtolower((string) ($parts['scheme'] ?? '')).'://'.strtolower((string) ($parts['host'] ?? '')).$port;
    }
}
