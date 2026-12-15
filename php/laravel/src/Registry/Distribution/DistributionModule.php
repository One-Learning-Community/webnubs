<?php

namespace WebNubs\Laravel\Registry\Distribution;

use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\Remote\Origin;

/** One widget of a Distribution: its descriptor, the module's bytes, and its other files. */
final readonly class DistributionModule
{
    /**
     * @param  Integrity|null  $moduleIntegrity  null means the digest is recorded, not checked (trust-on-first-install)
     * @param  list<DistributionFile>  $files  the non-module files installed with it
     * @param  string  $sourceLabel  where the bytes came from (a folder, an archive), for a refusal to name
     * @param  string|null  $archiveIntegrity  the hash of the archive this came from, when it came from one
     * @param  string|null  $version  the widget's version, when known
     */
    public function __construct(
        public Descriptor $descriptor,
        public string $moduleBytes,
        public ?Integrity $moduleIntegrity,
        public array $files,
        public string $sourceLabel,
        public ?string $archiveIntegrity = null,
        public ?string $version = null,
        public ?Origin $origin = null,
    ) {}

    /** The same module, installed from a registry: the registry and package it came from are recorded with it. */
    public function withOrigin(Origin $origin): self
    {
        return new self(
            $this->descriptor, $this->moduleBytes, $this->moduleIntegrity, $this->files, $this->sourceLabel,
            $this->archiveIntegrity, $this->version, $origin,
        );
    }
}
