<?php

namespace WebNubs\Laravel\Authoring;

use JsonException;
use RuntimeException;
use WebNubs\Laravel\Registry\AuthoringFiles;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * The name to show a widget by (FORM-042, FORM-043).
 *
 * A widget names itself with its form schema's root `x-grout.name`, a key in its catalog, and the
 * key resolves as FORM-031 resolves any: the widget's catalog for the locale, then the key itself,
 * never another language's catalog. Anything short of that (no form schema, a schema naming
 * nothing, no catalog for the locale, a file that fails its install record or will not parse)
 * leaves the title the module was installed with. Read through the verified bytes and remembered
 * for the request.
 */
final class WidgetName
{
    /** @var array<string, string> */
    private array $names = [];

    public function __construct(private readonly AuthoringFiles $files) {}

    /** A locale as catalogs and browsers name it. Laravel writes a regional one `pt_BR`; a language tag is `pt-BR`. */
    public static function languageTag(string $locale): string
    {
        return str_replace('_', '-', $locale);
    }

    public function of(InstalledModule $module, string $locale): string
    {
        $locale = self::languageTag($locale);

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
