<?php

namespace WebNubs\Laravel\Console;

use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Integrity\MalformedIntegrity;
use WebNubs\Laravel\Integrity\UnsupportedHashAlgorithm;
use WebNubs\Laravel\Registry\Distribution\Descriptor;
use WebNubs\Laravel\Registry\Distribution\DescriptorRefused;
use WebNubs\Laravel\Registry\InstallRefused;
use WebNubs\Laravel\Registry\Models\InstalledModule;
use WebNubs\Laravel\Registry\Models\InstalledModuleFile;
use WebNubs\Laravel\Registry\Remote\Candidate;
use WebNubs\Laravel\Registry\Remote\Change;
use WebNubs\Laravel\Registry\Remote\RegistryInstaller;
use WebNubs\Laravel\Registry\WidgetInstaller;

#[Signature('webnubs:install
    {from? : The widget distribution folder. Every path in a manifest or a flag is relative to it}
    {--archive= : A widget tarball (a .tgz) to install instead of a folder; needs --integrity}
    {--integrity= : With --archive: the integrity value that pins the tarball, e.g. sha512-<base64> (INTEGRITY-012). With --package: the hash you approve, so no question is asked}
    {--package= : A package to install from a registry, name or name@version; a tag such as latest names a version to approve}
    {--registry= : With --package: the registry to ask, instead of the configured one}
    {--allow-origin-change : With --package: replace a widget that was installed from somewhere else}
    {--manifest= : Listed manifest to verify the folder against (INTEGRITY-001)}
    {--trust-on-first-install : Record digests without verifying anything, to bootstrap}
    {--name= : With trust-on-first-install and no grout.json: the widget name}
    {--title= : With trust-on-first-install and no grout.json: the widget title}
    {--module= : With trust-on-first-install and no grout.json: the module file (default: the one *.js directly in from)}
    {--elements= : With trust-on-first-install and no grout.json: the element manifest, custom-elements.json}
    {--schema= : With trust-on-first-install and no grout.json: the form schema, form-schema.json}
    {--i18n= : With trust-on-first-install and no grout.json: a directory whose *.json files are catalogs, each named for its locale}
    {--migrations= : With trust-on-first-install and no grout.json: the migrations entry}')]
#[Description('Verify a widget distribution (a tarball and its integrity, a folder and a manifest, or a package from a registry), then install and record it')]
class InstallCommand extends Command
{
    /** The flags that describe a layout. A folder with a grout.json or a manifest already has one. */
    private const LAYOUT_FLAGS = ['name', 'title', 'module', 'elements', 'schema', 'i18n', 'migrations'];

    public function handle(WidgetInstaller $installer, RegistryInstaller $registry): int
    {
        $archive = $this->option('archive');
        $from = $this->argument('from');
        $package = $this->option('package');

        if ($package === null && ($this->option('registry') !== null || $this->option('allow-origin-change'))) {
            return $this->refuse('--registry and --allow-origin-change go with --package.');
        }
        if ($package !== null) {
            return $this->fromPackage($registry, (string) $package, $from);
        }

        if ($archive !== null) {
            return $this->fromArchive($installer, (string) $archive, $from);
        }

        if ($from === null) {
            $this->error('Pass a widget folder, or --archive=<file> with --integrity=<value>.');

            return self::FAILURE;
        }

        return $this->fromFolder($installer, (string) $from);
    }

    private function fromPackage(RegistryInstaller $registry, string $package, ?string $from): int
    {
        $others = array_values(array_filter(
            ['archive', 'manifest', 'trust-on-first-install', ...self::LAYOUT_FLAGS],
            fn (string $flag) => $this->option($flag) !== null && $this->option($flag) !== false,
        ));
        if ($from !== null || $others !== []) {
            return $this->refuse('--package stands alone. Drop '.($from !== null ? 'the folder' : '--'.implode(', --', $others)).'.');
        }

        $url = $this->option('registry') === null ? null : (string) $this->option('registry');
        try {
            $candidate = $registry->inspect($package, $url);
        } catch (InstallRefused $e) {
            return $this->refuse($e->getMessage());
        }
        $this->preview($candidate);

        $shown = $candidate->integrity->toSri();
        $given = $this->option('integrity');
        if ($given !== null) {
            try {
                $approved = Integrity::parse((string) $given);
            } catch (MalformedIntegrity|UnsupportedHashAlgorithm $e) {
                return $this->refuse('The --integrity value cannot be read: '.$e->getMessage());
            }
            if ($approved->algorithm !== $candidate->integrity->algorithm || ! hash_equals($approved->digest, $candidate->integrity->digest)) {
                return $this->refuse("The hash you gave is not the one the registry reports for {$candidate->package->spec()} ({$shown}). Check it, and approve the hash shown.");
            }
        } elseif (! $this->input->isInteractive()) {
            return $this->refuse("A run with no one to ask cannot approve an install. Pass --integrity={$shown} to approve exactly this hash.");
        } elseif (! $this->confirm('Install this?', false)) {
            $this->line('Nothing was installed.');

            return self::SUCCESS;
        }

        return $this->perform(
            fn () => $registry->install($candidate->package->spec(), $shown, $url, (bool) $this->option('allow-origin-change')),
            verified: true,
        );
    }

    private function preview(Candidate $c): void
    {
        $change = match ($c->change) {
            Change::New => 'a new widget',
            Change::Update => "an update from {$c->installedVersion}",
            Change::Reinstall => "the same version as installed ({$c->installedVersion})",
            Change::Downgrade => "a downgrade from {$c->installedVersion}",
            Change::OtherOrigin => "replaces {$c->widget}, installed from ".($c->installedOrigin === null ? 'a tarball or folder' : "{$c->installedOrigin->package} at {$c->installedOrigin->registry}").'; needs --allow-origin-change',
        };
        $imports = $c->externals === [] ? 'none' : implode(', ', $c->externals);
        if ($c->unsuppliedExternals !== []) {
            $imports .= ' (the active runtime does not supply: '.implode(', ', $c->unsuppliedExternals).')';
        }

        $this->line("Package:   {$c->package->spec()} from {$c->package->source->url}");
        $this->line("Widget:    {$c->widget} (\"{$c->title}\")");
        $this->line("This is:   {$change}");
        $this->line("Imports:   {$imports}");
        $this->line("Module:    {$c->moduleBytes} bytes");
        $this->line('Form:      '.($c->hasFormSchema ? 'has a form schema' : 'no form schema, so the editor has no form to show for it'));
        $this->line("Integrity: {$c->integrity->toSri()}");
    }

    private function fromArchive(WidgetInstaller $installer, string $archive, ?string $from): int
    {
        $integrity = $this->option('integrity');
        $others = array_values(array_filter(
            ['manifest', 'trust-on-first-install', ...self::LAYOUT_FLAGS],
            fn (string $flag) => $this->option($flag) !== null && $this->option($flag) !== false,
        ));

        if ($from !== null || $others !== []) {
            $this->error('--archive stands alone with --integrity. Drop '.($from !== null ? 'the folder' : '--'.implode(', --', $others)).'.');

            return self::FAILURE;
        }
        if ($integrity === null) {
            $this->error('Pass --integrity=<value>, the pin for the archive. Installing an archive nothing vouches for is not an option. Take it from whoever published the tarball; to print the value for a tarball you packed yourself, run `php artisan webnubs:integrity <file>`.');

            return self::FAILURE;
        }
        if (! is_file($archive)) {
            $this->error("No file at \"{$archive}\".");

            return self::FAILURE;
        }

        return $this->perform(fn () => $installer->installArchiveFile($archive, (string) $integrity), verified: true);
    }

    private function fromFolder(WidgetInstaller $installer, string $from): int
    {
        $manifestFile = $this->option('manifest');
        $trust = (bool) $this->option('trust-on-first-install');

        if (! is_dir($from)) {
            $this->error("No directory at \"{$from}\".");

            return self::FAILURE;
        }
        if ($this->option('integrity') !== null) {
            $this->error('--integrity pins a tarball; pass it with --archive. A folder is checked against --manifest.');

            return self::FAILURE;
        }
        if ($manifestFile === null && ! $trust) {
            $this->error('Pass --manifest=<file>, or --trust-on-first-install to bootstrap without one. '
                .'Installing unverified bytes silently is not an option.');

            return self::FAILURE;
        }

        $layout = array_values(array_filter(self::LAYOUT_FLAGS, fn (string $flag) => $this->option($flag) !== null));

        if ($manifestFile !== null && $layout !== []) {
            return $this->refuse('--'.implode(', --', $layout).' describe a layout for trust-on-first-install. A --manifest '
                .'already lists every file with its role and integrity, so pass one or the other.');
        }
        if ($manifestFile !== null) {
            return $this->perform(fn () => $installer->installFolder($from, (string) $manifestFile), verified: true);
        }

        $this->warn('Trust-on-first-install: digests are being RECORDED, not CHECKED. This discharges '
            .'none of INTEGRITY-001/002/003, and for any element manifest, form schema, catalog or migrations '
            .'entry none of AUTHORING-004, FORM-002, FORM-029 or MIGRATE-010: their digests are RECORDED, not '
            .'CHECKED, too (the content checks still run). Afterwards, `php artisan webnubs:manifest <path>...` '
            .'prints a manifest for just the modules recorded here, files included, to pass as --manifest '
            .'when this folder is installed again.');

        if (is_file(rtrim($from, '/').'/grout.json')) {
            if ($layout !== []) {
                return $this->refuse('--'.implode(', --', $layout).' describe a layout, and this folder already has a grout.json. Pass one or the other.');
            }

            return $this->perform(fn () => $installer->trustFolder($from), verified: false);
        }

        foreach (['name', 'title'] as $required) {
            if ($this->option($required) === null) {
                $this->error("This folder has no grout.json, so --{$required} is needed to describe it.");

                return self::FAILURE;
            }
        }

        return $this->perform(fn () => $installer->trustDescriptor($from, $this->descriptorFromFlags($from)), verified: false);
    }

    /**
     * The descriptor the flags describe. Nothing is inferred except the module, when the folder
     * holds exactly one *.js directly in it.
     *
     * @throws InstallRefused
     */
    private function descriptorFromFlags(string $from): Descriptor
    {
        $module = $this->option('module');
        if ($module === null) {
            $found = array_map('basename', glob(rtrim($from, '/').'/*.js') ?: []);
            if (count($found) !== 1) {
                throw new InstallRefused('"'.$from.'" holds '.count($found).' *.js files directly in it. Name the module with --module.');
            }
            $module = $found[0];
        }

        $document = [
            'descriptorVersion' => 1,
            'name' => (string) $this->option('name'),
            'title' => (string) $this->option('title'),
            'module' => (string) $module,
            'externals' => [],
        ];
        if ($this->option('elements') !== null) {
            $document['elementManifest'] = (string) $this->option('elements');
        }
        if ($this->option('schema') !== null) {
            $document['formSchema'] = (string) $this->option('schema');
        }
        if ($this->option('migrations') !== null) {
            $document['migrations'] = (string) $this->option('migrations');
        }
        if ($this->option('i18n') !== null) {
            $document['catalogs'] = $this->catalogs($from, (string) $this->option('i18n'));
        }

        try {
            return Descriptor::fromJson(json_encode($document, JSON_UNESCAPED_SLASHES));
        } catch (DescriptorRefused $e) {
            throw new InstallRefused($e->getMessage(), 0, $e);
        }
    }

    /**
     * Every *.json directly in the directory is a catalog, its locale the basename.
     *
     * @return array<string, string> locale => path
     *
     * @throws InstallRefused
     */
    private function catalogs(string $from, string $value): array
    {
        $dir = rtrim($value, '/');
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

        $catalogs = [];
        foreach ($names as $name) {
            $catalogs[substr($name, 0, -strlen('.json'))] = "{$dir}/{$name}";
        }

        return $catalogs;
    }

    /** @param callable(): list<InstalledModule> $install */
    private function perform(callable $install, bool $verified): int
    {
        try {
            $modules = $install();
        } catch (InstallRefused $e) {
            return $this->refuse($e->getMessage());
        }

        $this->report($modules, $verified ? 'verified' : 'recorded');

        return self::SUCCESS;
    }

    private function refuse(string $message): int
    {
        $this->error("REFUSED — {$message}");
        $this->line('Nothing was installed.');

        return self::FAILURE;
    }

    /** @param list<InstalledModule> $modules */
    private function report(array $modules, string $state): void
    {
        $digest = fn (Integrity $i) => $i->algorithm->value.'-'.substr($i->digest, 0, 16).'…';

        $rows = [];
        $fileCount = 0;
        foreach ($modules as $m) {
            $rows[] = [$state, $m->path, $digest($m->integrity)];
            $files = $m->files->all();
            usort($files, fn (InstalledModuleFile $a, InstalledModuleFile $b) => [$a->role->rank(), $a->locale] <=> [$b->role->rank(), $b->locale]);
            foreach ($files as $f) {
                $rows[] = [$state, "  {$f->role->value}".($f->locale === '' ? '' : " {$f->locale}"), $digest($f->integrity)];
                $fileCount++;
            }
        }
        $this->table(['', 'Module', 'Integrity'], $rows);

        foreach ($modules as $m) {
            $facts = [];
            if ($m->config_version !== null) {
                $facts[] = "configVersion {$m->config_version}";
            }
            if ($m->custom_field_tags !== null) {
                $facts[] = 'custom-field tags '.json_encode($m->custom_field_tags, JSON_UNESCAPED_SLASHES);
            }
            if ($facts !== []) {
                $this->line("{$m->path}: ".implode('; ', $facts));
            }

            $earlier = InstalledModule::where('name', $m->name)->where('id', '!=', $m->id)->count();
            if ($earlier > 0) {
                $this->line("{$m->path}: keeping {$earlier} earlier version".($earlier === 1 ? '' : 's').' installed, so content pinned to them still renders.');
            }
        }

        $this->info(count($modules).' module(s)'.($fileCount === 0 ? '' : " and {$fileCount} file(s)").' installed.');
    }
}
