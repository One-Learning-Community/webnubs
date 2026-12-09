<?php

use App\Grout\Installer\ModuleInstaller;
use App\Grout\Integrity\Integrity;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;

/**
 * Adds `served_path`: where a module's bytes are served, `widgets/<hex16>/<file>`. The logical
 * `path` stays the identity content and manifests use; `served_path` is derived from it.
 *
 * The backfill hashes the current files into place rather than re-installing. A migration has
 * no source directory and no publisher manifest, so it cannot re-install. It can, however,
 * re-verify each current file against the digest the install record already vouches for, the
 * same digest the viewer checks. So it promotes only bytes the record already trusts. Anything
 * else stays null, and the page says to run `grout:install`.
 *
 * Uses DB::table, not the model, so this migration keeps its meaning as the model evolves.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('installed_modules', function (Blueprint $table) {
            $table->string('served_path')->nullable()->after('path');
        });

        $installer = app(ModuleInstaller::class);

        DB::table('installed_modules')->whereNull('served_path')->orderBy('id')->get()
            ->each(function (object $row) use ($installer) {
                try {
                    $served = $installer->adoptInstalledFile($row->path, Integrity::parse($row->integrity));
                } catch (InvalidArgumentException|RuntimeException) {
                    $served = null; // a recorded integrity this host cannot parse vouches for nothing
                }

                if ($served === null) {
                    Log::warning("grout: \"{$row->path}\" has no file matching its recorded integrity, so it has "
                        .'no served path. Run `php artisan grout:install` for it again.');

                    return;
                }

                DB::table('installed_modules')->where('id', $row->id)->update(['served_path' => $served]);
            });
    }

    /** Files are left alone: they are content-addressed and harmless. */
    public function down(): void
    {
        Schema::table('installed_modules', function (Blueprint $table) {
            $table->dropColumn('served_path');
        });
    }
};
