<?php

namespace WebNubs\Laravel\Registry\Placement;

use Illuminate\Support\Facades\Storage;

/** Picks the placement for a disk, by its driver: a local disk is hard-linked, any other disk is written through the filesystem contract. */
class PlacementFactory
{
    /**
     * @param  string  $prefix  a folder inside the disk; the placement's root
     */
    public function for(string $disk, string $prefix, string $staging): Placement
    {
        $driver = config("filesystems.disks.{$disk}.driver");

        $prefix = trim($prefix, '/');

        if ($driver !== 'local') {
            return new DiskPlacement(Storage::disk($disk), $prefix);
        }

        $root = rtrim(Storage::disk($disk)->path(''), '/');

        return new LocalPlacement($prefix === '' ? $root : "{$root}/{$prefix}", $staging);
    }
}
