<?php

namespace App\Grout\Installer;

use App\Grout\Integrity\Integrity;

final readonly class ManifestEntry
{
    /**
     * @param  Integrity|null  $integrity  null only under trust-on-first-install
     * @param  string|null  $source  the module's path inside `--from`; null means its basename
     * @param  list<DistributionFile>  $files  the non-module files installed with it
     */
    public function __construct(
        public string $path,
        public ?Integrity $integrity,
        public string $title,
        public ?string $source = null,
        public array $files = [],
    ) {}

    public function filename(): string
    {
        return basename($this->path);
    }

    /** Where the module sits inside `--from`, relative to it. */
    public function sourceFile(): string
    {
        return $this->source ?? $this->filename();
    }
}
