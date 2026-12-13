<?php

namespace App\Console\Commands\Conformance;

use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use stdClass;
use WebNubs\Laravel\Integrity\HashAlgorithm;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Integrity\MalformedIntegrity;
use WebNubs\Laravel\Integrity\UnsupportedHashAlgorithm;
use WebNubs\Laravel\Registry\Distribution\Descriptor;
use WebNubs\Laravel\Registry\Distribution\DescriptorRefused;
use WebNubs\Laravel\Registry\Distribution\Distribution;
use WebNubs\Laravel\Registry\Distribution\DistributionFile;
use WebNubs\Laravel\Registry\Distribution\DistributionModule;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\InstallRefused;

/**
 * The tier's `install` command (D-02): the request, translated into a package Distribution and
 * handed to the registry's Installer, the service `webnubs:install` uses, resolved from the
 * container.
 *
 * WHAT IS TRANSLATED, AND NOTHING ELSE (cases.js calls the install-case shape the suite's own
 * wire format, which "a host's adapter translates into whatever its own installer reads"):
 *  - each module's `data:` URL is decoded to bytes and held in memory. A request-supplied id
 *    never becomes a filename this adapter writes. It becomes the module's file name,
 *    `<id>.js`, and its package name, `conformance-<id>` lowercased, with the title the id. The
 *    descriptor checks both. An id that cannot be those is refused as the install's rejection;
 *  - a module whose `role` is `migration-records` becomes a `migrations` file on the widget
 *    module's entry: that is this host's distribution path for records, and MIGRATE-010 its hash
 *    requirement (FileRole). `widget-module` is the entry's module;
 *  - `integrity` is re-encoded from the suite's `<name>-<base64>` to the hex an Integrity holds,
 *    whatever length the digest is, so a planted wrong-length digest is a mismatch. A value that is
 *    not `<name>-<strict base64>` goes to Integrity::parse, whose own refusal is the report;
 *  - `servedFrom` and `supplied` are dropped: this host verifies per module and records no
 *    origin.
 * The installer then verifies, checks, places and records exactly as for `webnubs:install`.
 *
 * THE LIVE INSTALL RECORD AND SERVED TREES ARE NEVER TOUCHED. Every install runs against a fresh
 * scratch directory under storage/app/grout/conformance-scratch/ (public, staging and authoring
 * roots, all on one filesystem so the installer's hard links work), with the registry's two
 * disks and its staging folder pointed at it, inside a database transaction that is always
 * rolled back. The installer's own DB::transaction nests as a savepoint. The scratch directory
 * is deleted and the configuration restored in `finally`.
 *
 * InstallRefused (IntegrityMismatch included) is the installer's declared refusal and maps to
 * `rejected` with its message as the report. Anything else propagates to a non-zero exit.
 */
#[Signature('grout:conformance:install')]
#[Description('Conformance adapter: verify and install modules through the registry Installer, in a scratch root, rolled back')]
class InstallAdapter extends AdapterCommand
{
    private const SRI = '#^([A-Za-z0-9]+)-([A-Za-z0-9+/]+={0,2})$#D';

    protected function answer(stdClass $request): array
    {
        $modules = $request->modules ?? null;
        if (! is_array($modules) || $modules === [] || ! array_is_list($modules)) {
            throw new MalformedRequest('"modules" must be a non-empty list.');
        }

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

            $item = ['i' => $i, 'id' => $module->id, 'bytes' => self::bytes($module->url, $i), 'integrity' => $module->integrity];
            if ($role === 'migration-records') {
                $records[] = $item;
            } else {
                $widgets[] = $item;
            }
        }
        if ($records !== [] && count($widgets) !== 1) {
            throw new MalformedRequest('a migration-records module belongs to exactly one widget module in the request.');
        }

        return $this->installInScratch($widgets, $records);
    }

    /**
     * @param  list<array{i: int, id: string, bytes: string, integrity: string}>  $widgets
     * @param  list<array{i: int, id: string, bytes: string, integrity: string}>  $records
     * @return array{outcome: string, report?: string}
     */
    private function installInScratch(array $widgets, array $records): array
    {
        $scratch = storage_path('app/grout/conformance-scratch/'.bin2hex(random_bytes(8)));
        foreach (['public', 'staging', 'authoring'] as $dir) {
            File::ensureDirectoryExists("{$scratch}/{$dir}");
        }

        $keys = [
            'filesystems.disks.grout_public.root' => "{$scratch}/public",
            'filesystems.disks.grout_authoring.root' => "{$scratch}/authoring",
            'webnubs.registry.staging' => "{$scratch}/staging",
        ];
        $config = array_map(fn (string $key) => config($key), array_combine(array_keys($keys), array_keys($keys)));

        config($keys);
        Storage::forgetDisk(['grout_public', 'grout_authoring']);
        DB::beginTransaction();

        try {
            $this->laravel->make(Installer::class)->install(self::distribution($widgets, $records));

            return ['outcome' => 'installed'];
        } catch (InstallRefused $e) {
            return ['outcome' => 'rejected', 'report' => $e->getMessage()];
        } finally {
            DB::rollBack();
            config($config);
            Storage::forgetDisk(['grout_public', 'grout_authoring']);
            File::deleteDirectory($scratch);
        }
    }

    /**
     * @param  list<array{i: int, id: string, bytes: string, integrity: string}>  $widgets
     * @param  list<array{i: int, id: string, bytes: string, integrity: string}>  $records
     *
     * @throws InstallRefused
     */
    private static function distribution(array $widgets, array $records): Distribution
    {
        $files = array_map(fn (array $r) => new DistributionFile(
            FileRole::Migrations, '', "r{$r['i']}.js", $r['bytes'], self::integrity($r['integrity']),
        ), $records);

        return new Distribution(array_map(function (array $w) use ($files) {
            $module = new stdClass;
            $module->descriptorVersion = 1;
            $module->name = 'conformance-'.strtolower($w['id']);
            $module->title = $w['id'];
            $module->module = "{$w['id']}.js";
            $module->externals = [];
            if ($files !== []) {
                $module->migrations = $files[0]->path;
            }
            try {
                $descriptor = Descriptor::fromObject($module);
            } catch (DescriptorRefused $e) {
                throw new InstallRefused("Module \"{$w['id']}\" cannot be installed: ".$e->getMessage(), 0, $e);
            }

            return new DistributionModule($descriptor, $w['bytes'], self::integrity($w['integrity']), $files, 'the install request');
        }, $widgets));
    }

    /**
     * The suite's `<name>-<base64>` as an Integrity, whatever length its digest is: a planted
     * digest that is the wrong length for its algorithm must reach the installer's comparison
     * and be refused there as a mismatch (INTEGRITY-002), not as a malformed value. Anything
     * else is the parser's to judge, in its own words.
     *
     * @throws InstallRefused
     */
    private static function integrity(string $value): Integrity
    {
        if (preg_match(self::SRI, $value, $m) === 1
            && ($algorithm = HashAlgorithm::tryFrom($m[1])) !== null
            && ($digest = base64_decode($m[2], true)) !== false
            && $digest !== ''
            && base64_encode($digest) === $m[2]) {
            return new Integrity($algorithm, bin2hex($digest));
        }

        try {
            return Integrity::parse($value);
        } catch (MalformedIntegrity|UnsupportedHashAlgorithm $e) {
            throw new InstallRefused($e->getMessage(), 0, $e);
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
}
