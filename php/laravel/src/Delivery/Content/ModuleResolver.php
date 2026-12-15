<?php

namespace WebNubs\Laravel\Delivery\Content;

use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * The installed module a stored `module` value names, for a host's own authoring code (the render
 * path has its own, which reports why a module could not be found).
 *
 * `{url, integrity}` (an array or a decoded object) names the installed version, current or not,
 * whose bytes hash to `integrity`; `url` is ignored. A bare logical path is the older form and names
 * the current version of that path. Anything else, or a module that is not installed, is null.
 */
final class ModuleResolver
{
    public function resolve(mixed $module): ?InstalledModule
    {
        if (is_string($module)) {
            return InstalledModule::current()->where('path', $module)->first();
        }

        $reference = is_object($module) ? get_object_vars($module) : (is_array($module) ? $module : null);
        $integrity = $reference['integrity'] ?? null;

        return is_string($integrity) ? InstalledModule::findByIntegrity($integrity) : null;
    }
}
