<?php

namespace WebNubs\Laravel\Registry;

use Illuminate\Support\Facades\DB;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Integrity\MalformedIntegrity;
use WebNubs\Laravel\Integrity\UnsupportedHashAlgorithm;
use WebNubs\Laravel\Registry\Models\InstalledModule;
use WebNubs\Laravel\Registry\Models\InstalledModuleFile;
use WebNubs\Laravel\Registry\Placement\PlacementFactory;

/**
 * Takes an installed widget, or one version of it, back out.
 *
 * This is the admin's deliberate act, the counterpart of an install. The package cannot see a host's
 * content, so it does not check whether any content still names what it removes: a host that stores
 * content checks that first. Content pinned to a removed version stops rendering, and says why.
 *
 * Rows go in one transaction. Placed bytes go after it, and only those no remaining row uses:
 * names are content-addressed, so two versions or two widgets may share one file.
 */
final class Uninstaller
{
    /** @param array<string, mixed> $config `config('webnubs.registry')` */
    public function __construct(
        private readonly PlacementFactory $placements,
        private readonly array $config,
    ) {}

    /**
     * Every version of one widget.
     *
     * @throws UninstallRefused no widget has that name
     */
    public function widget(string $name): UninstallReport
    {
        $rows = InstalledModule::where('name', $name)->get();
        if ($rows->isEmpty()) {
            throw new UninstallRefused("No widget named \"{$name}\" is installed.");
        }

        return $this->remove($name, $rows->all());
    }

    /**
     * One version of a widget, named by its hash (hex or base64).
     *
     * @throws UninstallRefused no such version, an unreadable hash, or the current version while older ones remain
     */
    public function version(string $name, Integrity|string $integrity): UninstallReport
    {
        try {
            $hash = $integrity instanceof Integrity ? $integrity : Integrity::parse($integrity);
        } catch (MalformedIntegrity|UnsupportedHashAlgorithm $e) {
            throw new UninstallRefused('That hash cannot be read: '.$e->getMessage(), 0, $e);
        }

        $row = InstalledModule::where('name', $name)->where('integrity', (string) $hash)->first();
        if ($row === null) {
            throw new UninstallRefused("\"{$name}\" has no installed version with the hash {$hash->toSri()}.");
        }

        $others = InstalledModule::where('name', $name)->where('id', '!=', $row->id)->count();
        if ($row->is_current && $others > 0) {
            throw new UninstallRefused(
                "That is the current version of \"{$name}\", and {$others} older ".($others === 1 ? 'version stays' : 'versions stay')
                .' installed. Remove the whole widget, or install the version you want to keep so it becomes current.'
            );
        }

        return $this->remove($name, [$row]);
    }

    /**
     * @param  list<InstalledModule>  $rows
     */
    private function remove(string $name, array $rows): UninstallReport
    {
        $served = [];
        $stored = [];
        foreach ($rows as $row) {
            $served[$row->disk][] = $row->served_path;
            foreach ($row->files as $file) {
                $stored[] = $file->stored_path;
            }
        }

        $ids = array_map(fn (InstalledModule $row) => $row->id, $rows);
        DB::transaction(function () use ($ids) {
            InstalledModuleFile::whereIn('installed_module_id', $ids)->delete();
            InstalledModule::whereIn('id', $ids)->delete();
        });

        $removed = 0;
        $staging = (string) $this->config['staging'];

        foreach ($served as $disk => $paths) {
            $unused = array_diff(array_unique($paths), InstalledModule::whereIn('served_path', $paths)->pluck('served_path')->all());
            $placement = $this->placements->for((string) $disk, (string) $this->config['module_prefix'], $staging);
            foreach ($unused as $path) {
                $placement->forget($path);
                $removed++;
            }
        }

        $unused = array_diff(array_unique($stored), InstalledModuleFile::whereIn('stored_path', $stored)->pluck('stored_path')->all());
        $placement = $this->placements->for((string) $this->config['authoring_disk'], (string) $this->config['authoring_prefix'], $staging);
        foreach ($unused as $path) {
            $placement->forget($path);
            $removed++;
        }

        return new UninstallReport($name, count($rows), $removed);
    }
}
