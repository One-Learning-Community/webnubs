<?php

namespace WebNubs\Laravel\Registry;

use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Support\Facades\Route;
use LogicException;
use RuntimeException;
use WebNubs\Laravel\Registry\Models\InstalledModule;
use WebNubs\Laravel\Registry\Models\InstalledModuleFile;

/**
 * The read side of an installed widget's authoring files, as an author page reads them.
 *
 * A file is found by ROW IDENTITY, (installed module, role, locale), and never by a path from
 * a request: the only path ever opened is the row's own `stored_path` under the authoring
 * disk's prefix, and it is checked before it is opened. Its digest (the first 16 hex of the
 * stored directory) names one set of bytes for its lifetime.
 *
 * verifiedBytes() is the install-time check again, at serve time: the bytes are read ONCE,
 * hashed with the row's own integrity algorithm, compared in constant time, and those same
 * bytes are what is returned. A file that no longer matches its install record is never served.
 *
 * The package's own route for these files is `routes/authoring.php`, off unless `webnubs.authoring.routes`.
 * This class is for authoring only. The render path never constructs it (MIGRATE-011).
 */
final readonly class AuthoringFiles
{
    /** The most bytes an authoring file may have when served. */
    public const MAX_BYTES = 1048576;

    public function __construct(private Filesystem $disk, private string $prefix = '') {}

    public function file(InstalledModule $module, FileRole $role, string $locale = ''): ?InstalledModuleFile
    {
        return InstalledModuleFile::query()
            ->where('installed_module_id', $module->id)
            ->where('role', $role->value)
            ->where('locale', $role === FileRole::Catalog ? $locale : '')
            ->first();
    }

    /**
     * The URL the editor fetches the row's bytes from: the package's authoring route, which names one
     * set of bytes by the row's digest.
     *
     * @throws LogicException the route is not enabled (`webnubs.authoring.routes`)
     */
    public function url(InstalledModuleFile $file): string
    {
        if (! Route::has('webnubs.authoring.file')) {
            throw new LogicException('The authoring-file route is off. Set webnubs.authoring.routes to true, or serve these files from your own route.');
        }

        return route('webnubs.authoring.file', [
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
     * @throws RuntimeException the path is not the canonical shape, is missing, cannot be read,
     *                          is over MAX_BYTES, or its bytes do not hash to the recorded
     *                          integrity. The message names the module and role, never a path.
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

        $prefix = trim($this->prefix, '/');
        $path = ($prefix === '' ? '' : "{$prefix}/").$file->stored_path;

        if (! $this->disk->exists($path)) {
            throw $fail('it is missing');
        }
        if ($this->disk->size($path) > self::MAX_BYTES) {
            throw $fail('it is over '.self::MAX_BYTES.' bytes');
        }
        $bytes = $this->disk->get($path);
        if (! is_string($bytes)) {
            throw $fail('it cannot be read');
        }
        if (strlen($bytes) > self::MAX_BYTES) {
            throw $fail('it is over '.self::MAX_BYTES.' bytes');
        }

        $integrity = $file->integrity;
        if (! $integrity->matchesBytes($bytes)) {
            throw $fail('its bytes do not hash to the recorded integrity');
        }

        return $bytes;
    }
}
