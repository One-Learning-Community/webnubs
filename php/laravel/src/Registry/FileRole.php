<?php

namespace WebNubs\Laravel\Registry;

/**
 * What a non-module file in a widget distribution IS. There is deliberately no `module` case:
 * the module's own facts (integrity, served path) live on its `installed_modules` row, so each
 * fact has one home and `installed_module_files` never records the module a second time.
 *
 * Stored names are canonical by role. Nothing from a manifest reaches a stored path except a
 * validated catalog locale.
 */
enum FileRole: string
{
    case ElementManifest = 'element-manifest';
    case FormSchema = 'form-schema';
    case Catalog = 'catalog';
    case Migrations = 'migrations';

    /** The authoring module: the classes of the widget's custom field elements (MODULE-041). */
    case AuthoringModule = 'authoring-module';

    /** The order an export lists files in, and the order they are reported. */
    public function rank(): int
    {
        return match ($this) {
            self::ElementManifest => 0,
            self::FormSchema => 1,
            self::Catalog => 2,
            self::Migrations => 3,
            self::AuthoringModule => 4,
        };
    }

    /** The file's name under `<authoring root>/<hex16>/`. */
    public function storedName(string $locale): string
    {
        return match ($this) {
            self::ElementManifest => 'custom-elements.json',
            self::FormSchema => 'form-schema.json',
            self::Catalog => "{$locale}.json",
            self::Migrations => 'migrations.js',
            self::AuthoringModule => 'authoring.js',
        };
    }

    public function extension(): string
    {
        return $this === self::Migrations || $this === self::AuthoringModule ? '.js' : '.json';
    }

    public function isJson(): bool
    {
        return $this->extension() === '.json';
    }

    /** The requirement that obliges a host to hash-cover this file (with INTEGRITY-002 for the refusal). */
    public function hashRequirement(): string
    {
        return match ($this) {
            self::ElementManifest => 'AUTHORING-004',
            self::FormSchema => 'FORM-002',
            self::Catalog => 'FORM-029',
            self::Migrations => 'MIGRATE-010',
            self::AuthoringModule => 'AUTHORING-004',
        };
    }

    /** @return list<string> */
    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
