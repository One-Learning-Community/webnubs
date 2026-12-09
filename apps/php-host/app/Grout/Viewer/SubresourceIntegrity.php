<?php

namespace App\Grout\Viewer;

use RuntimeException;

/**
 * SHA-384 subresource integrity for a file the host serves, computed from the bytes on disk when a
 * page renders (INTEGRITY-004). Nothing is stored, so nothing can be stale: the hash is of what this
 * deploy serves. Memoised per request; about 17 files and half a megabyte per page.
 *
 * Defense in depth, never the guarantee (INTEGRITY-005): a browser without import-map integrity
 * ignores the key silently. The guarantee is install-time verification and the viewer's digest check.
 */
final class SubresourceIntegrity
{
    /** @var array<string, string> */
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

    /** As forFile, for a file that must exist: a missing host asset is a broken deploy. */
    public function forRequiredFile(string $absolutePath): string
    {
        return $this->forFile($absolutePath)
            ?? throw new RuntimeException("Cannot compute integrity: \"{$absolutePath}\" is not a readable file.");
    }
}
