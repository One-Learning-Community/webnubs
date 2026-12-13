<?php

namespace App\Grout\Authoring;

use JsonException;
use RuntimeException;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * The name this host shows a widget by (FORM-042, FORM-043).
 *
 * A widget names itself with its form schema's root `x-grout.name`, a key in its catalog, and the
 * key resolves as FORM-031 resolves any: the bundle catalog for the active locale (this host has
 * no platform override catalog), then the key itself. Anything short of that, a module with no
 * form schema, a schema naming nothing, no catalog for the locale, a file that fails its install
 * record or will not parse, leaves the title the module was installed with: a manifest's title, or
 * its file name. Read at draw time through the verified bytes, so a catalog changed by a reinstall
 * shows without anything else being rewritten. Memoised per instance, and an instance lives for
 * one request (AppServiceProvider binds it scoped).
 */
class WidgetName
{
    /** @var array<string, string> */
    private array $names = [];

    public function __construct(private AuthoringFiles $files) {}

    public function of(InstalledModule $module, string $locale): string
    {
        return $this->names["{$module->id}\0{$locale}"] ??= $this->resolve($module, $locale);
    }

    private function resolve(InstalledModule $module, string $locale): string
    {
        $title = (string) $module->title;

        $schemaFile = $this->files->file($module, FileRole::FormSchema);
        $catalogFile = $this->files->file($module, FileRole::Catalog, $locale);
        if ($schemaFile === null || $catalogFile === null) {
            return $title;
        }

        try {
            $schema = json_decode($this->files->verifiedBytes($schemaFile), true, 512, JSON_THROW_ON_ERROR);
            $key = is_array($schema) && is_array($schema['x-grout'] ?? null) ? ($schema['x-grout']['name'] ?? null) : null;
            if (! is_string($key) || $key === '') {
                return $title;
            }

            $catalog = json_decode($this->files->verifiedBytes($catalogFile), true, 512, JSON_THROW_ON_ERROR);
        } catch (RuntimeException|JsonException) {
            return $title;
        }

        $name = is_array($catalog) ? ($catalog[$key] ?? null) : null;

        return is_string($name) && trim($name) !== '' ? $name : $key;
    }
}
