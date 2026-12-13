<?php

namespace App\Grout\Viewer;

use App\Grout\Runtime\RuntimeBuilds;
use App\Grout\Runtime\RuntimeManifest;
use App\Grout\Runtime\RuntimeNotBuilt;

/**
 * What this host publishes about each widget substrate it supplies (MODULE-003), and what its
 * conformance claim records for each (MODULE-004): the published version range, and the versions
 * at both ends of it that the conformance suite was run against.
 *
 * Nothing is held here. The figures are the active runtime build's runtime.json, the file the
 * import map is built from, so the range cannot be published for a module the page does not map.
 */
final class SubstrateClaims
{
    public function __construct(private readonly RuntimeBuilds $runtime) {}

    /**
     * @return list<array{specifier: string, range: string, lowest: string, highest: string}>
     *
     * @throws RuntimeNotBuilt there is no active build, or it has no runtime.json
     */
    public function all(): array
    {
        try {
            return RuntimeManifest::fromFile($this->runtime->activeFile('runtime.json'))->substrates();
        } catch (RuntimeNotBuilt $e) {
            throw $e;
        } catch (\RuntimeException $e) {
            throw new RuntimeNotBuilt("the active build has no usable runtime.json: {$e->getMessage()}");
        }
    }
}
