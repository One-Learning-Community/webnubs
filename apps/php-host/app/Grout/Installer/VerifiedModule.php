<?php

namespace App\Grout\Installer;

use App\Grout\Integrity\Integrity;

final readonly class VerifiedModule
{
    /**
     * @param  list<VerifiedFile>  $files
     * @param  list<string>|null  $customFieldTags  null when no element manifest was installed
     */
    public function __construct(
        public string $path,
        public Integrity $integrity,
        public string $title,
        public string $source,
        /** true when the digest was recorded under trust-on-first-install rather than checked */
        public bool $recordedOnly,
        /** where the bytes are served: `ModuleInstaller::servedPath($path, $sha256)` */
        public string $servedPath,
        /** sha256 hex of the source bytes, whatever algorithm the manifest pinned */
        public string $sha256,
        public array $files = [],
        /** the installed form schema's `configVersion`, once the gate has passed it */
        public ?int $configVersion = null,
        /** the module's path inside `--from` exactly as the manifest or flags gave it; recorded as `source` */
        public ?string $sourcePath = null,
        public ?array $customFieldTags = null,
        /** the theming tokens the element manifest declares (MODULE-031); null when none */
        public ?array $tokens = null,
    ) {}

    /**
     * The same module, carrying what the content checks derived from its verified files.
     *
     * @param  list<string>|null  $customFieldTags
     */
    public function withChecks(?int $configVersion, ?array $customFieldTags, ?array $tokens = null): self
    {
        return new self(
            $this->path, $this->integrity, $this->title, $this->source, $this->recordedOnly,
            $this->servedPath, $this->sha256, $this->files, $configVersion, $this->sourcePath, $customFieldTags,
            $tokens,
        );
    }
}
