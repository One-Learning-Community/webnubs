<?php

namespace App\Grout\Authoring;

use App\Grout\Installer\FileRole;
use App\Models\InstalledModule;
use App\Models\InstalledModuleFile;
use RuntimeException;

/**
 * An installed module's authoring files, as the author page reads them (D-06).
 *
 * A file is found by ROW IDENTITY, (installed module, role, locale), and never by a path from a
 * request: the only path ever opened is the row's own `stored_path` under the private authoring
 * root, and it is checked before it is opened. Its URL carries the row's digest (the first 16
 * hex of its stored directory), so a URL names one set of bytes for its lifetime and a
 * superseded digest is simply not found.
 *
 * verifiedBytes() is the install-time check again, at serve time: the bytes are read ONCE,
 * hashed with the row's own integrity algorithm, compared in constant time, and those same
 * bytes are what is returned. A file that no longer matches its install record is never served.
 *
 * This class is authoring-only. The render path never constructs it (MIGRATE-011).
 */
final readonly class AuthoringFiles
{
    /** The most bytes an authoring file may have when served; one more is read to detect excess. */
    public const MAX_BYTES = 1048576;

    public function __construct(private string $root) {}

    public function file(InstalledModule $module, FileRole $role, string $locale = ''): ?InstalledModuleFile
    {
        return InstalledModuleFile::query()
            ->where('installed_module_id', $module->id)
            ->where('role', $role->value)
            ->where('locale', $role === FileRole::Catalog ? $locale : '')
            ->first();
    }

    /** The digest-bearing URL the author page fetches the row's bytes from. */
    public function url(InstalledModuleFile $file): string
    {
        return route('author.file', [
            'module' => $file->installed_module_id,
            'role' => $file->role->value,
            'locale' => $file->locale === '' ? '-' : $file->locale,
            'digest' => self::digest($file),
        ]);
    }

    /** The row's digest as it appears in a URL: the first 16 hex of its stored directory. */
    public static function digest(InstalledModuleFile $file): string
    {
        return substr($file->stored_path, 0, 16);
    }

    /**
     * The file's bytes, verified against the install record.
     *
     * @throws RuntimeException the path is not the canonical shape, leaves the root, is a
     *                          symlink, cannot be read, is over MAX_BYTES, or its bytes do not
     *                          hash to the recorded integrity. The message names the module and
     *                          role, never a filesystem path.
     */
    public function verifiedBytes(InstalledModuleFile $file): string
    {
        $module = (string) ($file->module?->path ?? "module #{$file->installed_module_id}");
        $fail = fn (string $why) => new RuntimeException(
            "The {$file->role->value} file of \"{$module}\" does not match its install record ({$why}); reinstall the module."
        );

        $canonical = '#^[0-9a-f]{16}/'.preg_quote($file->role->storedName($file->locale), '#').'$#D';
        if (preg_match($canonical, $file->stored_path) !== 1) {
            throw $fail('its recorded path is not canonical');
        }

        $root = realpath($this->root);
        $path = "{$this->root}/{$file->stored_path}";
        if ($root === false || is_link($path) || is_link(dirname($path))) {
            throw $fail('it is missing or a link');
        }
        $real = realpath($path);
        if ($real === false || ! str_starts_with($real, $root.DIRECTORY_SEPARATOR) || ! is_file($real)) {
            throw $fail('it is missing');
        }

        $bytes = @file_get_contents($real, false, null, 0, self::MAX_BYTES + 1);
        if ($bytes === false) {
            throw $fail('it cannot be read');
        }
        if (strlen($bytes) > self::MAX_BYTES) {
            throw $fail('it is over '.self::MAX_BYTES.' bytes');
        }

        $integrity = $file->integrity;
        if (! hash_equals($integrity->digest, hash($integrity->algorithm->value, $bytes))) {
            throw $fail('its bytes do not hash to the recorded integrity');
        }

        return $bytes;
    }
}
