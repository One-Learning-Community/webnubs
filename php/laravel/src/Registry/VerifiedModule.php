<?php

namespace WebNubs\Laravel\Registry;

use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\Remote\Origin;

final readonly class VerifiedModule
{
    /**
     * @param  list<VerifiedFile>  $files
     * @param  list<string>  $externals
     * @param  list<string>|null  $customFieldTags  the descriptor's authoring.elements, sorted (AUTHORING-004); null before the checks ran
     */
    public function __construct(
        /** the widget's package name: its identity across versions */
        public string $name,
        /** the LOGICAL path, `<widgets dir>/<module basename>` */
        public string $path,
        public Integrity $integrity,
        public string $title,
        /** the module's verified bytes, read once; what is staged, re-hashed and placed */
        public string $bytes,
        /** true when the digest was recorded under trust-on-first-install rather than checked */
        public bool $recordedOnly,
        /** where the bytes are served: `Installer::servedPath($path, $sha256)` */
        public string $servedPath,
        /** sha256 hex of the source bytes, whatever algorithm the manifest pinned */
        public string $sha256,
        public array $files = [],
        public array $externals = [],
        public ?string $archiveIntegrity = null,
        public ?string $version = null,
        /** the installed form schema's `configVersion`, once the gate has passed it */
        public ?int $configVersion = null,
        /** the module's path inside the distribution, as the descriptor gave it; recorded as `source` */
        public ?string $sourcePath = null,
        public ?array $customFieldTags = null,
        /** the theming tokens the element manifest declares (MODULE-031); null when none */
        public ?array $tokens = null,
        public ?Origin $origin = null,
        /** the form schema's slot fields (FORM-058); null when it has none */
        public ?array $slotFields = null,
        public array $authoringElements = [],
    ) {}

    /**
     * The same module, carrying what the content checks derived from its verified files.
     *
     * @param  list<string>|null  $customFieldTags
     */
    public function withChecks(?int $configVersion, ?array $customFieldTags, ?array $tokens = null, ?array $slotFields = null): self
    {
        return new self(
            $this->name, $this->path, $this->integrity, $this->title, $this->bytes, $this->recordedOnly,
            $this->servedPath, $this->sha256, $this->files, $this->externals, $this->archiveIntegrity,
            $this->version, $configVersion, $this->sourcePath, $customFieldTags, $tokens, $this->origin,
            $slotFields, $this->authoringElements,
        );
    }
}
