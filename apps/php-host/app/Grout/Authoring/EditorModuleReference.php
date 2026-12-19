<?php

namespace App\Grout\Authoring;

use InvalidArgumentException;
use WebNubs\Laravel\Delivery\Content\ModuleReferences;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * The `{url, integrity}` an entry's `module` carries when the author page's editor writes it: the
 * package's reference, its integrity in the SRI base64 spelling INTEGRITY-014 requires of content.
 * (The editor's preview converts it to the hex spelling the runtime viewer verifies; stored
 * content never changes spelling.)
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
        return $this->references->for($module);
    }

    /**
     * A stored `module` value as the editor gets it: a bare logical path, this host's older form,
     * is pinned to the current version's reference; anything else is left exactly as stored.
     * A path this host cannot resolve is left too, for the save to name.
     */
    public function normalise(mixed $module): mixed
    {
        if (! is_string($module)) {
            return $module;
        }
        $row = InstalledModule::current()->where('path', $module)->first();
        try {
            return $row === null ? $module : $this->for($row);
        } catch (InvalidArgumentException) {
            return $module;
        }
    }
}
