<?php

namespace App\Grout\Installer;

use App\Grout\Integrity\Integrity;

/**
 * A distribution file whose bytes were read once and hashed. `bytes` is that exact string: it is
 * what the content checks read, and what is staged, re-hashed and placed, so the bytes checked
 * and the bytes installed are one value.
 */
final readonly class VerifiedFile
{
    public function __construct(
        public FileRole $role,
        public string $locale,
        public Integrity $integrity,
        /** sha256 hex of `bytes`, whatever algorithm the manifest pinned; names the stored directory */
        public string $sha256,
        /** relative to `--from`, as the manifest gave it */
        public string $sourcePath,
        /** relative to the authoring root: `<hex16>/<canonical name>` */
        public string $storedPath,
        public string $bytes,
        /** true when the digest was recorded under trust-on-first-install rather than checked */
        public bool $recordedOnly,
    ) {}
}
