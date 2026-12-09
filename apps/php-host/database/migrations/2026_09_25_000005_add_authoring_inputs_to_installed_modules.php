<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A module now installs with the files an authoring surface reads: its element manifest, form
 * schema, locale catalogs and an optional migrations entry. Each is hash-verified at install and
 * recorded here, one row per (module, role, locale).
 *
 * `locale` is `''` for every role except a catalog, never NULL: SQLite treats NULLs as distinct
 * in a unique index, so a NULL would let one module carry two form schemas.
 *
 * On `installed_modules`, three nullable columns:
 *  - `source`             the module's path inside the install's `--from`, exactly as given; null
 *                         when the manifest or flags gave none (the basename, as before)
 *  - `config_version`     the installed form schema's top-level `configVersion`; null when no
 *                         form schema was installed (FORM-001 permits a widget none)
 *  - `custom_field_tags`  AUTHORING-004's tag set, derived from the element manifest; null when
 *                         no element manifest was installed, `[]` when one was and it defines none
 *
 * Additive only, with no backfill: an existing row stays module-only until it is reinstalled.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('installed_module_files', function (Blueprint $table) {
            $table->id();
            $table->foreignId('installed_module_id')->constrained()->cascadeOnDelete();
            $table->string('role');
            $table->string('locale')->default('');
            $table->string('integrity');
            $table->string('stored_path');
            $table->string('source_path');
            $table->timestamps();

            $table->unique(['installed_module_id', 'role', 'locale']);
        });

        Schema::table('installed_modules', function (Blueprint $table) {
            $table->string('source')->nullable()->after('path');
            $table->unsignedInteger('config_version')->nullable();
            $table->json('custom_field_tags')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('installed_module_files');

        Schema::table('installed_modules', function (Blueprint $table) {
            $table->dropColumn(['source', 'config_version', 'custom_field_tags']);
        });
    }
};
