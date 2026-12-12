<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The theming tokens a module's element manifest declares (MODULE-031), taken at install from
 * the manifest's verified bytes (MODULE-032) and passed to the viewer with the install record.
 * Null when no element manifest was installed or it declares none.
 *
 * Additive only, with no backfill: an existing row gains its tokens when it is reinstalled.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('installed_modules', function (Blueprint $table) {
            $table->json('tokens')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('installed_modules', function (Blueprint $table) {
            $table->dropColumn('tokens');
        });
    }
};
