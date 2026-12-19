<?php

namespace App\Grout\Viewer;

use InvalidArgumentException;
use RuntimeException;
use WebNubs\Laravel\Delivery\Page\SubresourceIntegrity;

/**
 * URLs for the page script that ships with this app (the author content list's
 * `author-index.js`; the learner pages' scripts are webnubs/laravel's player), versioned by
 * their bytes: `<base>/boot.js?v=<first 16 hex of sha256>`. A deploy that changes a file
 * changes its URL, so a browser holding the old one in cache fetches the new one.
 *
 * `?v=` is a cache key, not an immutable URL. The server answers the current bytes for any
 * `v`, so this is not the ENVELOPE-015 guarantee widget modules get. That is acceptable for
 * files shipped with the app, whose page is always rendered with the digest of the bytes on
 * disk.
 *
 * The closed set of names is the traversal guard. Memoised per instance, which the container
 * scopes to one request.
 */
final class HostAsset
{
    private const NAMES = ['author-index.js'];

    /** @var array<string, string> */
    private array $urls = [];

    public function __construct(
        private readonly string $publicRoot,
        private readonly string $baseUrl,
        private readonly SubresourceIntegrity $integrity = new SubresourceIntegrity,
    ) {}

    /**
     * @throws InvalidArgumentException a name outside the closed set
     * @throws RuntimeException the file is missing: a broken deploy
     */
    public function url(string $name): string
    {
        if (! in_array($name, self::NAMES, true)) {
            throw new InvalidArgumentException("\"{$name}\" is not a host asset.");
        }

        return $this->urls[$name] ??= $this->versioned($name);
    }

    /** SHA-384 integrity of the asset's bytes, for an import map or a script tag (INTEGRITY-004). */
    public function integrity(string $name): string
    {
        if (! in_array($name, self::NAMES, true)) {
            throw new InvalidArgumentException("\"{$name}\" is not a host asset.");
        }

        return $this->integrity->forRequiredFile("{$this->publicRoot}/{$name}");
    }

    private function versioned(string $name): string
    {
        $file = "{$this->publicRoot}/{$name}";
        $digest = is_file($file) ? hash_file('sha256', $file) : false;

        if ($digest === false) {
            throw new RuntimeException("The host asset \"{$name}\" is missing from this deploy.");
        }

        return rtrim($this->baseUrl, '/')."/{$name}?v=".substr($digest, 0, 16);
    }
}
