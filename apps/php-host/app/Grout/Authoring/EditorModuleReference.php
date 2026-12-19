<?php

namespace App\Grout\Authoring;

use InvalidArgumentException;
use WebNubs\Laravel\Delivery\Content\ModuleReferences;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Integrity\MalformedIntegrity;
use WebNubs\Laravel\Integrity\UnsupportedHashAlgorithm;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * The `{url, integrity}` an entry's `module` carries when the author page's editor writes it.
 *
 * The integrity is the hex spelling (`sha256-<hex>`), not the package's SRI base64: the editor's
 * preview hands the document straight to the runtime viewer, which verifies only the hex
 * spelling (one spelling, nothing normalised on the verification path) and keys its install
 * record the same way. This host's resolver reads both, so a reference stored in either
 * spelling still names the same installed module.
 */
final readonly class EditorModuleReference
{
    public function __construct(private ModuleReferences $references) {}

    /**
     * @return array{url: string, integrity: string}
     *
     * @throws InvalidArgumentException the row has no served path to point at
     */
    public function for(InstalledModule $module): array
    {
        return ['url' => $this->references->for($module)['url'], 'integrity' => (string) $module->integrity];
    }

    /**
     * A stored `module` value as the editor gets it: a bare logical path pinned to the current
     * version's reference, and a `{url, integrity}` with its integrity in the hex spelling.
     * Anything this host cannot resolve is left as it is, for the save to name.
     */
    public function normalise(mixed $module): mixed
    {
        if (is_string($module)) {
            $row = InstalledModule::current()->where('path', $module)->first();
            try {
                return $row === null ? $module : $this->for($row);
            } catch (InvalidArgumentException) {
                return $module;
            }
        }
        if (is_object($module) && is_string($module->integrity ?? null)) {
            try {
                $module = clone $module;
                $module->integrity = (string) Integrity::parse($module->integrity);
            } catch (MalformedIntegrity|UnsupportedHashAlgorithm) {
            }
        }

        return $module;
    }
}
