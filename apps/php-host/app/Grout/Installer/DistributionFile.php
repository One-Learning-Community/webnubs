<?php

namespace App\Grout\Installer;

use App\Grout\Integrity\Integrity;

/** One non-module file a manifest (or the trust-on-first-install flags) lists under a module. */
final readonly class DistributionFile
{
    public function __construct(
        public FileRole $role,
        /** relative to the install's `--from` directory; untrusted until the installer resolves it */
        public string $path,
        /** null only under trust-on-first-install */
        public ?Integrity $integrity,
        /** `''` unless this is a catalog */
        public string $locale = '',
    ) {}

    /** How a refusal names this file: `<module path> <role> [<locale>] (<source path>)`. */
    public function label(string $modulePath): string
    {
        $locale = $this->locale === '' ? '' : " {$this->locale}";

        return "{$modulePath} {$this->role->value}{$locale} ({$this->path})";
    }
}
