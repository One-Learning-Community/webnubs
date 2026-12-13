<?php

namespace WebNubs\Laravel\Delivery\Page;

use RuntimeException;

/**
 * SHA-384 subresource integrity for a file on local disk, computed from its bytes. Memoised per
 * instance. Defense in depth, never the guarantee: a browser without import-map integrity ignores
 * the key silently. The guarantee is install-time verification and the viewer's digest check.
 */
final class SubresourceIntegrity
{
    /** @var array<string, ?string> */
    private array $memo = [];

    /** `sha384-<base64>` of the file, or null when it is not a readable file. */
    public function forFile(string $absolutePath): ?string
    {
        if (array_key_exists($absolutePath, $this->memo)) {
            return $this->memo[$absolutePath];
        }
        $raw = is_file($absolutePath) ? hash_file('sha384', $absolutePath, true) : false;

        return $this->memo[$absolutePath] = $raw === false ? null : 'sha384-'.base64_encode($raw);
    }

    /** As forFile, for a file that must exist. */
    public function forRequiredFile(string $absolutePath): string
    {
        return $this->forFile($absolutePath)
            ?? throw new RuntimeException("Cannot compute integrity: \"{$absolutePath}\" is not a readable file.");
    }
}
