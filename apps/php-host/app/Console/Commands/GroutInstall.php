<?php

namespace App\Console\Commands;

use App\Grout\Installer\DistributionFile;
use App\Grout\Installer\FileRole;
use App\Grout\Installer\InstallRefused;
use App\Grout\Installer\Manifest;
use App\Grout\Installer\ModuleInstaller;
use App\Grout\Installer\VerifiedModule;
use App\Grout\Integrity\Integrity;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

#[Signature('grout:install
    {from : The widget distribution directory. Every path in a manifest or a flag is relative to it}
    {--manifest= : Manifest to verify the distribution against (INTEGRITY-001)}
    {--trust-on-first-install : Record digests without verifying anything, to bootstrap}
    {--module= : With trust-on-first-install: the module file (default: every *.js directly in from)}
    {--elements= : With trust-on-first-install: the element manifest, custom-elements.json}
    {--schema= : With trust-on-first-install: the form schema, form-schema.json}
    {--i18n= : With trust-on-first-install: a directory whose *.json files are catalogs, each named for its locale}
    {--migrations= : With trust-on-first-install: the migrations entry}')]
#[Description('Verify a widget distribution against a manifest, then install and record it')]
class GroutInstall extends Command
{
    /** option => role, in the order files are listed */
    private const FILE_FLAGS = [
        'elements' => FileRole::ElementManifest,
        'schema' => FileRole::FormSchema,
        'i18n' => FileRole::Catalog,
        'migrations' => FileRole::Migrations,
    ];

    public function handle(ModuleInstaller $installer): int
    {
        $from = (string) $this->argument('from');
        $manifestFile = $this->option('manifest');
        $trust = (bool) $this->option('trust-on-first-install');

        if (! is_dir($from)) {
            $this->error("No directory at \"{$from}\".");

            return self::FAILURE;
        }

        if ($manifestFile === null && ! $trust) {
            $this->error('Pass --manifest=<file>, or --trust-on-first-install to bootstrap without one. '
                .'Installing unverified bytes silently is not an option.');

            return self::FAILURE;
        }

        $layoutFlags = array_values(array_filter(
            ['module', ...array_keys(self::FILE_FLAGS)],
            fn (string $flag) => $this->option($flag) !== null,
        ));

        if ($manifestFile !== null && $layoutFlags !== []) {
            $this->error('REFUSED — --'.implode(', --', $layoutFlags).' describe a layout for trust-on-first-install. A --manifest '
                .'already lists every file with its role and integrity, so pass one or the other.');
            $this->line('Nothing was installed.');

            return self::FAILURE;
        }

        try {
            $manifest = $manifestFile !== null
                ? Manifest::fromFile($manifestFile)
                : Manifest::trustOnFirstInstall($from, $installer->widgetsDir(), $this->option('module'), $this->filesFromFlags($from));

            if (! $manifest->verifies) {
                $this->warn('Trust-on-first-install: digests are being RECORDED, not CHECKED. This discharges '
                    .'none of INTEGRITY-001/002/003, and for any element manifest, form schema, catalog or migrations '
                    .'entry none of AUTHORING-004, FORM-002, FORM-029 or MIGRATE-010: their digests are RECORDED, not '
                    .'CHECKED, too (the content checks still run). Afterwards, `php artisan grout:manifest <path>...` '
                    .'prints a manifest for just the modules recorded here, files included, to pass as --manifest '
                    .'when this directory is installed again.');
            }

            $modules = $installer->install($manifest, $from);
        } catch (InstallRefused $e) {
            $this->error("REFUSED — {$e->getMessage()}");
            $this->line('Nothing was installed.');

            return self::FAILURE;
        }

        $this->report($modules);

        return self::SUCCESS;
    }

    /**
     * The files the flags name, relative to $from, with null integrities. Nothing is inferred: a
     * file is installed only because a flag names it.
     *
     * @return list<DistributionFile>
     *
     * @throws InstallRefused
     */
    private function filesFromFlags(string $from): array
    {
        $files = [];

        foreach (self::FILE_FLAGS as $flag => $role) {
            $value = $this->option($flag);
            if ($value === null) {
                continue;
            }

            if ($role !== FileRole::Catalog) {
                $files[] = new DistributionFile($role, (string) $value, null);

                continue;
            }

            // Every *.json directly in the directory is a catalog, its locale the basename. The
            // installer validates each locale and resolves each path inside $from.
            $dir = rtrim((string) $value, '/');
            $absolute = rtrim($from, '/')."/{$dir}";
            if (! is_dir($absolute)) {
                throw new InstallRefused("--i18n=\"{$value}\": there is no directory at \"{$absolute}\".");
            }

            $names = array_values(array_filter(
                scandir($absolute) ?: [],
                fn (string $name) => ! str_starts_with($name, '.') && str_ends_with($name, '.json') && is_file("{$absolute}/{$name}"),
            ));
            sort($names);
            if ($names === []) {
                throw new InstallRefused("--i18n=\"{$value}\": \"{$absolute}\" holds no *.json catalogs.");
            }

            foreach ($names as $name) {
                $files[] = new DistributionFile($role, "{$dir}/{$name}", null, substr($name, 0, -strlen('.json')));
            }
        }

        return $files;
    }

    /** @param list<VerifiedModule> $modules */
    private function report(array $modules): void
    {
        $state = fn (bool $recordedOnly) => $recordedOnly ? 'recorded' : 'verified';
        $digest = fn (Integrity $i) => $i->algorithm->value.'-'.substr($i->digest, 0, 16).'…';

        $rows = [];
        foreach ($modules as $m) {
            $rows[] = [$state($m->recordedOnly), $m->path, $digest($m->integrity)];
            foreach ($m->files as $f) {
                $rows[] = [$state($f->recordedOnly), "  {$f->role->value}".($f->locale === '' ? '' : " {$f->locale}"), $digest($f->integrity)];
            }
        }
        $this->table(['', 'Module', 'Integrity'], $rows);

        foreach ($modules as $m) {
            $facts = [];
            if ($m->configVersion !== null) {
                $facts[] = "configVersion {$m->configVersion}";
            }
            if ($m->customFieldTags !== null) {
                $facts[] = 'custom-field tags '.json_encode($m->customFieldTags, JSON_UNESCAPED_SLASHES);
            }
            if ($facts !== []) {
                $this->line("{$m->path}: ".implode('; ', $facts));
            }
        }

        $files = array_sum(array_map(fn (VerifiedModule $m) => count($m->files), $modules));
        $this->info(count($modules).' module(s)'.($files === 0 ? '' : " and {$files} file(s)").' installed.');
    }
}
