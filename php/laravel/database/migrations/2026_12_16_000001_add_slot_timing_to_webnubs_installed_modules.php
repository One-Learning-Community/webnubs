<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A module's declared slot timing (MODULE-040): "timeline" for a module that presents its
 * slots at each slot's authored time, null for every other module.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('webnubs_installed_modules', function (Blueprint $table) {
            $table->string('slot_timing')->nullable()->after('config_version');
        });
    }

    public function down(): void
    {
        Schema::table('webnubs_installed_modules', function (Blueprint $table) {
            $table->dropColumn('slot_timing');
        });
    }
};
