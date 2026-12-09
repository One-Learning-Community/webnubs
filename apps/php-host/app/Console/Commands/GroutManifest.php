<?php

namespace App\Console\Commands;

use App\Grout\Installer\FileRole;
use App\Models\InstalledModule;
use App\Models\InstalledModuleFile;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

/**
 * With no arguments this prints the host's install record: every module on the host. That
 * verifies a reinstall only from a directory holding all of them. A per-directory manifest is
 * the publisher's, or a per-path export made by naming the modules. The shape is this host's,
 * not normative (F-03).
 *
 * The export carries the whole verified distribution: a module's `source` (its path inside
 * `--from`) when one was given, and its `files` (element manifest, form schema, catalogs by
 * locale, migrations), each `{role, locale?, path, integrity}`, in the shape Manifest::fromArray
 * parses. So exporting and then installing `--manifest` from the same directory round-trips. A
 * module with no source and no files prints exactly the three keys it always did.
 */
#[Signature('grout:manifest
    {paths?* : Installed module paths to export, e.g. widgets/webnubs-estimate.js; none exports the whole install record}')]
#[Description('Print the whole install record, or only the named paths, as a manifest for grout:install --manifest')]
class GroutManifest extends Command
{
    public function handle(): int
    {
        /** @var list<string> $paths */
        $paths = array_values(array_unique(array_map('strval', (array) $this->argument('paths'))));

        $rows = InstalledModule::with('files')->orderBy('path')->get();

        if ($paths !== []) {
            // Matched in PHP, exactly and case-sensitively. A SQL whereIn under a _ci
            // collation would match a differently-cased path the installer then refuses.
            $rows = $rows->filter(fn (InstalledModule $m) => in_array($m->path, $paths, true))->values();

            $missing = array_values(array_diff($paths, $rows->pluck('path')->all()));

            if ($missing !== []) {
                $this->output->getErrorStyle()->error(
                    'Not installed: '.implode(', ', array_map(fn (string $p) => "\"{$p}\"", $missing)).'. '
                    .'No manifest was printed. Run `php artisan grout:manifest` with no arguments to see the install record.'
                );

                return self::FAILURE;
            }
        }

        $modules = $rows->map(function (InstalledModule $m) {
            $files = $m->files->all();
            usort($files, fn (InstalledModuleFile $a, InstalledModuleFile $b) => [$a->role->rank(), $a->locale] <=> [$b->role->rank(), $b->locale]);

            return [
                'path' => $m->path,
                ...($m->source === null ? [] : ['source' => $m->source]),
                'integrity' => (string) $m->integrity,
                'title' => $m->title,
                ...($files === [] ? [] : ['files' => array_map(fn (InstalledModuleFile $f) => [
                    'role' => $f->role->value,
                    ...($f->role === FileRole::Catalog ? ['locale' => $f->locale] : []),
                    'path' => $f->source_path,
                    'integrity' => (string) $f->integrity,
                ], $files)]),
            ];
        });

        $this->line(json_encode(['modules' => $modules], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));

        return self::SUCCESS;
    }
}
