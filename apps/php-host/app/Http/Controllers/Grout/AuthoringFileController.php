<?php

namespace App\Http\Controllers\Grout;

use App\Grout\Authoring\AuthoringFiles;
use App\Http\Controllers\Controller;
use Illuminate\Http\Response;
use RuntimeException;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * Serves an installed module's form schema, catalogs and migrations entry to the author page
 * (D-06), from private storage.
 *
 * Every segment of the URL is an IDENTITY, never a path: a module id, a role from a closed set
 * (the route admits `form-schema|catalog|migrations`; the element manifest is never served,
 * because the page takes the custom-field tag set from the install record), a locale or `-`,
 * and the row's 16-hex digest. The file opened is the row's own stored path, re-verified
 * against the install record before a byte is sent (AuthoringFiles::verifiedBytes). A digest
 * other than the row's current one is not found.
 *
 * The migrations entry is served here and only here, for the author page: nothing on the render
 * path references this route (MIGRATE-011).
 */
class AuthoringFileController extends Controller
{
    public function __invoke(AuthoringFiles $files, string $module, string $role, string $locale, string $digest): Response
    {
        $installed = InstalledModule::find((int) $module) ?? abort(404);
        $fileRole = FileRole::tryFrom($role);
        if ($fileRole === null || $fileRole === FileRole::ElementManifest) {
            abort(404);
        }

        $file = $files->file($installed, $fileRole, $locale === '-' ? '' : $locale) ?? abort(404);
        if (($locale === '-') !== ($file->locale === '') || ! hash_equals(AuthoringFiles::digest($file), $digest)) {
            abort(404);
        }

        try {
            $bytes = $files->verifiedBytes($file);
        } catch (RuntimeException) {
            return response(
                "This {$fileRole->value} file of \"{$installed->path}\" does not match its install record; reinstall the module.",
                503,
                ['Content-Type' => 'text/plain; charset=utf-8', 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'no-store'],
            );
        }

        return response($bytes, 200, [
            'Content-Type' => $fileRole->isJson() ? 'application/json; charset=utf-8' : 'text/javascript; charset=utf-8',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, max-age=31536000, immutable',
        ]);
    }
}
