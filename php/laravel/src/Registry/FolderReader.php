<?php

namespace WebNubs\Laravel\Registry;

use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\Distribution\Descriptor;
use WebNubs\Laravel\Registry\Distribution\Distribution;
use WebNubs\Laravel\Registry\Distribution\DistributionFile;
use WebNubs\Laravel\Registry\Distribution\DistributionModule;
use WebNubs\Laravel\Registry\Distribution\ListedEntry;
use WebNubs\Laravel\Registry\Distribution\ListedManifest;

/**
 * Reads a distribution from a folder. Every path a descriptor gives (a module's `module`, a
 * file's path) goes through one resolver before anything is read: a segment allowlist, the
 * role's extension, no symlink, and a realpath that stays under the folder. A JSON file over
 * MAX_JSON_BYTES is refused before it is read in full. Each file is read ONCE into a string; that
 * string is what the installer hashes, checks, stages, re-hashes and places.
 *
 * Nothing is hashed here. The installer verifies what this returns.
 */
final class FolderReader
{
    /** One segment of a path inside the folder: no `.`, `..`, empty or dot-leading segment matches. */
    private const SAFE_SEGMENT = '/^[A-Za-z0-9][A-Za-z0-9._-]*$/D';

    /** The most bytes a JSON-role file may have. Checked before the file is read in full. */
    public const MAX_JSON_BYTES = 1048576;

    /**
     * A folder and the listed manifest that pins each file's integrity.
     *
     * @throws InstallRefused
     */
    public static function read(string $dir, ListedManifest $manifest): Distribution
    {
        $dir = rtrim($dir, '/');

        return new Distribution(array_map(
            fn (ListedEntry $entry) => self::readModule($dir, $entry->descriptor, $entry->integrity),
            $manifest->entries,
        ));
    }

    /**
     * Trust on first install: one descriptor, a folder, and no integrity to check against. Every
     * digest is recorded, not verified.
     *
     * @throws InstallRefused
     */
    public static function trust(string $dir, Descriptor $descriptor): Distribution
    {
        return new Distribution([self::readModule(rtrim($dir, '/'), $descriptor, [])]);
    }

    /**
     * @param  array<string, Integrity>  $integrity  by path
     *
     * @throws InstallRefused
     */
    private static function readModule(string $dir, Descriptor $descriptor, array $integrity): DistributionModule
    {
        $source = self::resolveInside($dir, $descriptor->module, '.js', "Module \"{$descriptor->name}\": module");
        $moduleBytes = @file_get_contents($source);
        if ($moduleBytes === false) {
            throw new InstallRefused("Could not read \"{$source}\" to hash it.");
        }

        $files = [];
        foreach ($descriptor->files() as $file) {
            $files[] = self::readFile($dir, $descriptor, $file['role'], $file['path'], $file['locale'], $integrity[$file['path']] ?? null);
        }

        return new DistributionModule(
            $descriptor, $moduleBytes, $integrity[$descriptor->module] ?? null, $files, $dir,
        );
    }

    /**
     * Read a distribution file ONCE. The cap is checked before the file is read in full, and the
     * read is bounded too, so a file growing between the two checks is still refused.
     *
     * @throws InstallRefused
     */
    private static function readFile(string $dir, Descriptor $descriptor, FileRole $role, string $path, string $locale, ?Integrity $integrity): DistributionFile
    {
        $file = new DistributionFile($role, $locale, $path, '', $integrity);
        $label = $file->label($descriptor->module);
        $source = self::resolveInside($dir, $path, $role->extension(), "Module \"{$descriptor->name}\": {$role->value}");

        $cap = $role->isJson() ? self::MAX_JSON_BYTES : null;
        $tooBig = fn (int $size) => new InstallRefused(
            "{$label} is {$size} bytes, over the ".self::MAX_JSON_BYTES.'-byte cap for a JSON authoring file. '
            .'It was refused before it was hashed.'
        );
        if ($cap !== null && ($size = (int) @filesize($source)) > $cap) {
            throw $tooBig($size);
        }

        $bytes = $cap === null ? @file_get_contents($source) : @file_get_contents($source, false, null, 0, $cap + 1);
        if ($bytes === false) {
            throw new InstallRefused("Could not read {$label} to hash it.");
        }
        if ($cap !== null && strlen($bytes) > $cap) {
            throw $tooBig(strlen($bytes));
        }

        return new DistributionFile($role, $locale, $path, $bytes, $integrity);
    }

    /**
     * The ONE resolver for a path a descriptor gives inside the folder: a file's path and the
     * module's. Returns the real path of a regular file under the folder.
     *
     * @throws InstallRefused naming the offending value
     */
    private static function resolveInside(string $sourceDir, string $relative, string $extension, string $label): string
    {
        $show = self::show($relative);
        $refuse = fn (string $why) => new InstallRefused("{$label} path {$show} is refused: {$why}");

        if ($relative === '') {
            throw $refuse('it is empty.');
        }
        if (str_contains($relative, "\0")) {
            throw $refuse('it contains a NUL byte.');
        }
        if (str_contains($relative, '\\')) {
            throw $refuse('it contains a backslash; separate segments with "/".');
        }
        if (str_starts_with($relative, '/')) {
            throw $refuse('it is absolute; every path is relative to the distribution folder.');
        }
        foreach (explode('/', $relative) as $segment) {
            if (preg_match(self::SAFE_SEGMENT, $segment) !== 1) {
                throw $refuse('segment '.self::show($segment).' is not allowed. A segment starts with a letter or digit and '
                    .'holds only letters, digits, ".", "_" and "-", so ".", ".." and empty segments never resolve.');
            }
        }
        if (! str_ends_with($relative, $extension)) {
            throw $refuse("this file must be a {$extension} file.");
        }

        $root = realpath($sourceDir);
        if ($root === false || ! is_dir($root)) {
            throw new InstallRefused("No directory at \"{$sourceDir}\".");
        }

        $joined = "{$sourceDir}/{$relative}";
        if (is_link($joined)) {
            throw $refuse('it is a symlink. Install the file itself.');
        }

        $real = realpath($joined);
        if ($real === false || ! is_file($real)) {
            throw new InstallRefused("{$label} {$show}: there is no file at \"{$joined}\".");
        }
        if (! str_starts_with($real, $root.'/')) {
            throw $refuse("it resolves to \"{$real}\", outside the distribution folder (\"{$root}\").");
        }

        return $real;
    }

    private static function show(string $value): string
    {
        return (string) json_encode($value, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    }
}
