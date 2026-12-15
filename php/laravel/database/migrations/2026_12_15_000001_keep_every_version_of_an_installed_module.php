<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * One row per installed VERSION of a module, so content pinned to a module's hash keeps finding
 * the bytes it was authored against after the widget is updated or reinstalled at another path.
 *
 * `is_current` marks the version new work uses; every row that existed before this migration is
 * current. A name may now have several rows (told apart by integrity) and a path may be shared by
 * a current row and its superseded versions, so the unique indexes on `name` and `path` go and
 * "one current row per name, and per path" is enforced by the installer, inside its transaction.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('webnubs_installed_modules', function (Blueprint $table) {
            $table->dropUnique(['name']);
            $table->dropUnique(['path']);
            $table->boolean('is_current')->default(true)->after('integrity');
            $table->unique(['name', 'integrity'], 'IDX_installed_modules_name_integrity');
            $table->index('integrity', 'IDX_installed_modules_integrity');
        });
    }

    /**
     * Going back means one row per name again, so the superseded versions are deleted (their file
     * rows with them). Content pinned to one of them will no longer find it.
     */
    public function down(): void
    {
        DB::table('webnubs_installed_modules')->where('is_current', false)->delete();

        Schema::table('webnubs_installed_modules', function (Blueprint $table) {
            $table->dropIndex('IDX_installed_modules_integrity');
            $table->dropUnique('IDX_installed_modules_name_integrity');
            $table->dropColumn('is_current');
            $table->unique('name');
            $table->unique('path');
        });
    }
};
