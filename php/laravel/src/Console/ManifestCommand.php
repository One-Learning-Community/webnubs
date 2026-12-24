<?php

namespace WebNubs\Laravel\Console;

use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Registry\Models\InstalledModule;
use WebNubs\Laravel\Registry\Models\InstalledModuleFile;

/**
 * Prints the host's install record, or only the modules named, in the LISTED form of a
 * manifest (INTEGRITY-013): each entry has the shape of a descriptor, with every path replaced
 * by `{path, integrity}` and the integrity in SRI base64 (INTEGRITY-014).
 *
 * Exporting and then installing with `--manifest` from the same folder round-trips, and every
 * file is then verified.
 */
#[Signature('webnubs:manifest
    {paths?* : Installed module paths (e.g. widgets/w.js) or widget names to export; none exports the whole install record}')]
#[Description('Print the install record, or only the named modules, as a listed manifest for webnubs:install --manifest')]
class ManifestCommand extends Command
{
    public function handle(): int
    {
        /** @var list<string> $wanted */
        $wanted = array_values(array_unique(array_map('strval', (array) $this->argument('paths'))));

        $rows = InstalledModule::current()->with('files')->orderBy('path')->get();

        if ($wanted !== []) {
            // Matched in PHP, exactly and case-sensitively, so a case-insensitive collation can't match more.
            $rows = $rows->filter(fn (InstalledModule $m) => in_array($m->path, $wanted, true) || in_array($m->name, $wanted, true))->values();

            $found = array_merge($rows->pluck('path')->all(), $rows->pluck('name')->all());
            $missing = array_values(array_diff($wanted, $found));

            if ($missing !== []) {
                $this->output->getErrorStyle()->error(
                    'Not installed: '.implode(', ', array_map(fn (string $p) => "\"{$p}\"", $missing)).'. '
                    .'No manifest was printed. Run `php artisan webnubs:manifest` with no arguments to see the install record.'
                );

                return self::FAILURE;
            }
        }

        $this->line(json_encode(['modules' => $rows->map(fn (InstalledModule $m) => $this->entry($m))->all()], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));

        return self::SUCCESS;
    }

    /** @return array<string, mixed> */
    private function entry(InstalledModule $m): array
    {
        $files = $m->files->all();
        usort($files, fn (InstalledModuleFile $a, InstalledModuleFile $b) => [$a->role->rank(), $a->locale] <=> [$b->role->rank(), $b->locale]);
        $listed = fn (InstalledModuleFile $f) => ['path' => $f->source_path, 'integrity' => $f->integrity->toSri()];

        $entry = [
            'descriptorVersion' => 1,
            'name' => $m->name,
            'title' => $m->title,
            'module' => ['path' => $m->source ?? basename($m->path), 'integrity' => $m->integrity->toSri()],
        ];

        foreach ([FileRole::ElementManifest->value => 'elementManifest', FileRole::FormSchema->value => 'formSchema'] as $role => $key) {
            foreach ($files as $f) {
                if ($f->role->value === $role) {
                    $entry[$key] = $listed($f);
                }
            }
        }

        $catalogs = [];
        foreach ($files as $f) {
            if ($f->role === FileRole::Catalog) {
                $catalogs[$f->locale] = $listed($f);
            }
        }
        if ($catalogs !== []) {
            $entry['catalogs'] = $catalogs;
        }

        foreach ($files as $f) {
            if ($f->role === FileRole::Migrations) {
                $entry['migrations'] = $listed($f);
            }
        }

        foreach ($files as $f) {
            if ($f->role === FileRole::AuthoringModule) {
                $entry['authoring'] = ['module' => $listed($f), 'elements' => array_values((array) ($m->custom_field_tags ?? []))];
            }
        }

        $entry['externals'] = array_values((array) ($m->externals ?? []));

        return $entry;
    }
}
