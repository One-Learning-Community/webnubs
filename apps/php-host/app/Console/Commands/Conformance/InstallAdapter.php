<?php

namespace App\Console\Commands\Conformance;

use App\Grout\Installer\InstallRefused;
use App\Grout\Installer\Manifest;
use App\Grout\Installer\ModuleInstaller;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use stdClass;

/**
 * The tier's `install` command (D-02): the request, translated into this host's manifest and
 * handed to ModuleInstaller, the service `grout:install` uses, resolved from the container.
 *
 * WHAT IS TRANSLATED, AND NOTHING ELSE (cases.js calls the install-case shape the suite's own
 * wire format, which "a host's adapter translates into whatever its own installer reads"):
 *  - each module's `data:` URL is decoded to bytes and written to a scratch source directory
 *    under a GENERATED name (`m0.js`, `r1.js`). A request-supplied id never becomes a filename
 *    this adapter writes; it becomes the manifest's logical path, `widgets/<id>.js`, which the
 *    installer validates itself;
 *  - a module whose `role` is `migration-records` becomes a `migrations` file on the widget
 *    module's entry: that is this host's distribution path for records, and MIGRATE-010 its hash
 *    requirement (FileRole). `widget-module` is this host's `module` entry;
 *  - `integrity` is re-encoded from the suite's `<name>-<base64>` to this host's
 *    `<name>-<hex>` (Integrity::parse reads hex, as the reference viewer does). A value that is
 *    not `<name>-<strict base64>` is passed through verbatim for the host's parser to judge;
 *  - `servedFrom` and `supplied` are dropped: this host verifies per module and records no
 *    origin.
 * The installer then verifies, checks, places and records exactly as for `grout:install`.
 *
 * THE LIVE INSTALL RECORD AND SERVED TREES ARE NEVER TOUCHED. Every install runs against a fresh
 * scratch directory under storage/app/grout/conformance-scratch/ (source, public, staging and
 * authoring roots, all on one filesystem so the installer's hard links work), with the public
 * path and the two config roots pointed at it, inside a database transaction that is always
 * rolled back. The installer's own DB::transaction nests as a savepoint. The scratch directory
 * is deleted and the configuration restored in `finally`.
 *
 * InstallRefused (IntegrityMismatch included) is the installer's declared refusal and maps to
 * `rejected` with its message as the report. Anything else propagates to a non-zero exit.
 */
#[Signature('grout:conformance:install')]
#[Description('Conformance adapter: verify and install modules through ModuleInstaller, in a scratch root, rolled back')]
class InstallAdapter extends AdapterCommand
{
    private const SRI = '#^([A-Za-z0-9]+)-([A-Za-z0-9+/]+={0,2})$#D';

    protected function answer(stdClass $request): array
    {
        $modules = $request->modules ?? null;
        if (! is_array($modules) || $modules === [] || ! array_is_list($modules)) {
            throw new MalformedRequest('"modules" must be a non-empty list.');
        }

        $sources = [];
        $widgets = [];
        $records = [];
        foreach ($modules as $i => $module) {
            if (! $module instanceof stdClass || ! is_string($module->id ?? null) || ! is_string($module->url ?? null)
                || ! is_string($module->integrity ?? null)) {
                throw new MalformedRequest("modules[{$i}] must carry string \"id\", \"url\" and \"integrity\".");
            }
            $role = $module->role ?? 'widget-module';
            if (! in_array($role, ['widget-module', 'migration-records'], true)) {
                throw new MalformedRequest("modules[{$i}] has role ".json_encode($role).', which is not in the suite\'s install-case format.');
            }

            $name = ($role === 'migration-records' ? 'r' : 'm')."{$i}.js";
            $sources[$name] = self::bytes($module->url, $i);

            $item = ['source' => $name, 'id' => $module->id, 'integrity' => self::hexIntegrity($module->integrity)];
            if ($role === 'migration-records') {
                $records[] = $item;
            } else {
                $widgets[] = $item;
            }
        }

        if ($records !== [] && count($widgets) !== 1) {
            throw new MalformedRequest('a migration-records module belongs to exactly one widget module in the request.');
        }

        $manifest = ['modules' => array_map(fn (array $w) => [
            'path' => "widgets/{$w['id']}.js",
            'source' => $w['source'],
            'integrity' => $w['integrity'],
            ...($records === [] ? [] : ['files' => array_map(fn (array $r) => [
                'role' => 'migrations', 'path' => $r['source'], 'integrity' => $r['integrity'],
            ], $records)]),
        ], $widgets)];

        return $this->installInScratch($manifest, $sources);
    }

    /**
     * @param  array<string, mixed>  $manifest
     * @param  array<string, string>  $sources  generated file name => bytes
     * @return array{outcome: string, report?: string}
     */
    private function installInScratch(array $manifest, array $sources): array
    {
        $scratch = storage_path('app/grout/conformance-scratch/'.bin2hex(random_bytes(8)));
        foreach (['source', 'public', 'staging', 'authoring'] as $dir) {
            File::ensureDirectoryExists("{$scratch}/{$dir}");
        }
        foreach ($sources as $name => $bytes) {
            file_put_contents("{$scratch}/source/{$name}", $bytes);
        }

        $publicPath = $this->laravel->publicPath();
        $config = ['grout.install_staging' => config('grout.install_staging'), 'grout.authoring_root' => config('grout.authoring_root')];

        $this->laravel->usePublicPath("{$scratch}/public");
        config(['grout.install_staging' => "{$scratch}/staging", 'grout.authoring_root' => "{$scratch}/authoring"]);
        DB::beginTransaction();

        try {
            $this->laravel->make(ModuleInstaller::class)->install(Manifest::fromArray($manifest), "{$scratch}/source");

            return ['outcome' => 'installed'];
        } catch (InstallRefused $e) {
            return ['outcome' => 'rejected', 'report' => $e->getMessage()];
        } finally {
            DB::rollBack();
            config($config);
            $this->laravel->usePublicPath($publicPath);
            File::deleteDirectory($scratch);
        }
    }

    /** A `data:` URL's bytes, decoded strictly. The suite's corpus carries every module this way. */
    private static function bytes(string $url, int $i): string
    {
        if (preg_match('#^data:([^,]*),(.*)$#Ds', $url, $m) !== 1) {
            throw new MalformedRequest("modules[{$i}].url is not a data: URL, and this adapter fetches nothing.");
        }
        if (str_ends_with($m[1], ';base64')) {
            $bytes = base64_decode($m[2], true);
            if ($bytes === false) {
                throw new MalformedRequest("modules[{$i}].url is not valid base64.");
            }

            return $bytes;
        }

        return rawurldecode($m[2]);
    }

    /** `<name>-<base64>` to `<name>-<hex>`, the one encoding step; anything else verbatim. */
    private static function hexIntegrity(string $value): string
    {
        if (preg_match(self::SRI, $value, $m) !== 1) {
            return $value;
        }
        $digest = base64_decode($m[2], true);
        if ($digest === false || $digest === '' || base64_encode($digest) !== $m[2]) {
            return $value;
        }

        return "{$m[1]}-".bin2hex($digest);
    }
}
