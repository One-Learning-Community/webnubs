<?php

namespace WebNubs\Laravel\Registry\Distribution;

use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\FileRole;

/** One non-module file of a distribution, read once: its bytes are what is hashed, checked and placed. */
final readonly class DistributionFile
{
    public function __construct(
        public FileRole $role,
        /** `''` unless this is a catalog */
        public string $locale,
        /** inside the distribution, as the descriptor gave it */
        public string $path,
        public string $bytes,
        /** null only under trust-on-first-install */
        public ?Integrity $integrity,
    ) {}

    /** How a refusal names this file: `<module path> <role> [<locale>] (<source path>)`. */
    public function label(string $modulePath): string
    {
        $locale = $this->locale === '' ? '' : " {$this->locale}";

        return "{$modulePath} {$this->role->value}{$locale} ({$this->path})";
    }
}
