<?php

namespace WebNubs\Laravel\Delivery\Page;

use Illuminate\Support\Collection;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * The host's theme for each widget, as createViewer's `tokens` option (ENVELOPE-038). The package
 * knows no theme store; a host binds its own.
 *
 * The result is keyed by the module's installed integrity, like the manifest, and each value is
 * `{values: object, authorTheming: bool}`. It is an object, and so is each `values`, even when
 * empty: the viewer refuses a list, and `[]` is what an empty PHP array encodes to.
 */
interface HostThemes
{
    /**
     * @param  Collection<string, InstalledModule>  $installed  keyed by logical path
     */
    public function for(Collection $installed): object;
}
