<?php

namespace WebNubs\Laravel\Authoring;

use JsonException;
use RuntimeException;
use WebNubs\Laravel\Registry\AuthoringFiles;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * An installed widget's own strings for one language: its catalog, key to string (FORM-028).
 *
 * Null when the widget has no catalog for the language, or its file fails the install record or will
 * not parse. Another language's catalog is never used in its place (FORM-033). Read through the
 * verified bytes and remembered for the request.
 */
final class WidgetCatalog
{
    /** @var array<string, array<string, string>|null> */
    private array $catalogs = [];

    public function __construct(private readonly AuthoringFiles $files) {}

    /** A locale as catalogs and browsers name it. Laravel writes a regional one `pt_BR`; a language tag is `pt-BR`. */
    public static function languageTag(string $locale): string
    {
        return str_replace('_', '-', $locale);
    }

    /** @return array<string, string>|null */
    public function of(InstalledModule $module, string $locale): ?array
    {
        $locale = self::languageTag($locale);
        $key = "{$module->id}\0{$locale}";
        if (! array_key_exists($key, $this->catalogs)) {
            $this->catalogs[$key] = $this->read($module, $locale);
        }

        return $this->catalogs[$key];
    }

    /** The string a key resolves to, or the key itself, so a missing string shows (FORM-031, FORM-034). */
    public function resolve(InstalledModule $module, string $locale, string $key): string
    {
        $text = ($this->of($module, $locale) ?? [])[$key] ?? '';

        return trim($text) !== '' ? $text : $key;
    }

    /** @return array<string, string>|null */
    private function read(InstalledModule $module, string $locale): ?array
    {
        $file = $this->files->file($module, FileRole::Catalog, $locale);
        if ($file === null) {
            return null;
        }
        try {
            $catalog = json_decode($this->files->verifiedBytes($file), true, 512, JSON_THROW_ON_ERROR);
        } catch (RuntimeException|JsonException) {
            return null;
        }

        return is_array($catalog) ? array_filter($catalog, is_string(...)) : null;
    }
}
