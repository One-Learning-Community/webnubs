<?php

namespace WebNubs\Laravel\Registry\Remote;

use WebNubs\Laravel\Integrity\Integrity;

/**
 * What an admin is shown before approving an install: the package as the registry describes it
 * and the widget the tarball turned out to hold. Nothing here has been installed.
 */
final readonly class Candidate
{
    /**
     * @param  string  $widget  the descriptor's name, the widget's identity
     * @param  ?string  $version  the version the tarball's own package.json states
     * @param  list<string>  $externals  what the widget imports by bare name
     * @param  list<string>  $unsuppliedExternals  those the active runtime does not supply (none are listed with no runtime active)
     * @param  bool  $hasFormSchema  the tarball carries a form schema; without one the editor has nothing to draw a form from
     * @param  Integrity  $integrity  the hash to approve: the registry's value, which the tarball matched
     */
    public function __construct(
        public ResolvedPackage $package,
        public string $widget,
        public string $title,
        public ?string $version,
        public array $externals,
        public array $unsuppliedExternals,
        public int $moduleBytes,
        public bool $hasFormSchema,
        public Integrity $integrity,
        public ?string $installedVersion,
        public ?Origin $installedOrigin,
        public Change $change,
    ) {}
}
