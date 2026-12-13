<?php

namespace App\Grout\Authoring;

use RuntimeException;
use WebNubs\Laravel\Registry\AuthoringFiles as RegistryAuthoringFiles;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Registry\Models\InstalledModule;
use WebNubs\Laravel\Registry\Models\InstalledModuleFile;

/**
 * An installed module's authoring files, as the author page reads them (D-06).
 *
 * Finding a file by row identity and reading its verified bytes are the package's
 * (WebNubs\Laravel\Registry\AuthoringFiles), and this class hands both straight to it. What it
 * adds is the host's side: the digest-bearing URL of the author page's authoring-file route,
 * which names one set of bytes for its lifetime, so a superseded digest is simply not found.
 *
 * This class is authoring-only. The render path never constructs it (MIGRATE-011).
 */
final readonly class AuthoringFiles
{
    /** The most bytes an authoring file may have when served. */
    public const MAX_BYTES = RegistryAuthoringFiles::MAX_BYTES;

    public function __construct(private RegistryAuthoringFiles $registry) {}

    public function file(InstalledModule $module, FileRole $role, string $locale = ''): ?InstalledModuleFile
    {
        return $this->registry->file($module, $role, $locale);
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
        return RegistryAuthoringFiles::digest($file);
    }

    /**
     * The file's bytes, verified against the install record.
     *
     * @throws RuntimeException the file is missing, not canonical, over MAX_BYTES, or does not
     *                          hash to its recorded integrity
     */
    public function verifiedBytes(InstalledModuleFile $file): string
    {
        return $this->registry->verifiedBytes($file);
    }
}
