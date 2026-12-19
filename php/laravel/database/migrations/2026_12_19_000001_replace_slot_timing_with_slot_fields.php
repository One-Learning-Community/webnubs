<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A module's slot fields (FORM-058): where its config keeps slot ids, recorded at install so the
 * agreement rule (ENVELOPE-048) never reparses a schema. Replaces `slot_timing` (MODULE-040,
 * withdrawn in 0.9.0-draft). Null for a module with no slot field.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('webnubs_installed_modules', function (Blueprint $table) {
            $table->json('slot_fields')->nullable()->after('config_version');
        });
        Schema::table('webnubs_installed_modules', function (Blueprint $table) {
            $table->dropColumn('slot_timing');
        });
    }

    public function down(): void
    {
        Schema::table('webnubs_installed_modules', function (Blueprint $table) {
            $table->string('slot_timing')->nullable()->after('config_version');
        });
        Schema::table('webnubs_installed_modules', function (Blueprint $table) {
            $table->dropColumn('slot_fields');
        });
    }
};
