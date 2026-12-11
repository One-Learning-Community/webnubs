<?php

namespace App\Grout\Viewer;

/**
 * What this host publishes about each widget substrate it supplies (MODULE-003), and what its
 * conformance claim records for each (MODULE-004): the published version range, and the versions
 * at both ends of it that the conformance suite was run against.
 *
 * Nothing is held here. A substrate is a row of `grout.runtime_modules` carrying a `substrate`
 * entry, the same table the import map is built from, so the range cannot be published for a
 * module the page does not map, and the page cannot map one without it being asked about.
 */
final class SubstrateClaims
{
    /** @param array<string, array<string, mixed>> $runtimeModules */
    public function __construct(private readonly array $runtimeModules) {}

    /** @return list<array{specifier: string, range: string, lowest: string, highest: string}> */
    public function all(): array
    {
        $claims = [];
        foreach ($this->runtimeModules as $specifier => $module) {
            if (isset($module['substrate'])) {
                $claims[] = [
                    'specifier' => $specifier,
                    'range' => $module['substrate']['range'],
                    'lowest' => $module['substrate']['lowest'],
                    'highest' => $module['substrate']['highest'],
                ];
            }
        }

        return $claims;
    }
}
