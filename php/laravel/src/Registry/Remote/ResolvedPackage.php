<?php

namespace WebNubs\Laravel\Registry\Remote;

use WebNubs\Laravel\Integrity\Integrity;

/** One exact version of a package, as a registry describes it: where its tarball is and its hash. */
final readonly class ResolvedPackage
{
    public function __construct(
        public Source $source,
        public string $name,
        public string $version,
        public string $tarballUrl,
        public Integrity $integrity,
    ) {}

    public function origin(): Origin
    {
        return new Origin($this->source->url, $this->name);
    }

    /** `name@version`, what an admin approves. */
    public function spec(): string
    {
        return "{$this->name}@{$this->version}";
    }
}
