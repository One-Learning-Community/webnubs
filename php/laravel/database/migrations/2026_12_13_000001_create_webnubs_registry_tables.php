<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The install record. A row means a widget module passed install-time verification, and the viewer
 * is only ever told about digests listed here.
 *
 * `path` is the logical path content and manifests name a module by; `served_path` is where its
 * bytes are served, derived from `path` and the bytes. `name` is the package name and the
 * widget's identity across versions. `externals` is the import-map externals the module declares.
 * `locale` on a file row is `''` unless its role is a catalog, never NULL: SQLite treats NULLs as
 * distinct in a unique index, so a NULL would let one module carry two form schemas.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('webnubs_installed_modules', function (Blueprint $table) {
            $table->id();
            $table->string('name')->unique();
            $table->string('disk');
            $table->string('path')->unique();
            $table->string('source')->nullable();
            $table->string('served_path')->nullable();
            $table->string('integrity');
            $table->string('archive_integrity')->nullable();
            $table->string('version')->nullable();
            $table->string('title');
            $table->json('externals');
            $table->unsignedInteger('config_version')->nullable();
            $table->json('custom_field_tags')->nullable();
            $table->json('tokens')->nullable();
            $table->timestamps();
        });

        Schema::create('webnubs_installed_module_files', function (Blueprint $table) {
            $table->id();
            $table->foreignId('installed_module_id')->constrained('webnubs_installed_modules')->cascadeOnDelete();
            $table->string('role');
            $table->string('locale')->default('');
            $table->string('integrity');
            $table->string('stored_path');
            $table->string('source_path');
            $table->timestamps();

            $table->unique(['installed_module_id', 'role', 'locale'], 'IDX_installed_module_files_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('webnubs_installed_module_files');
        Schema::dropIfExists('webnubs_installed_modules');
    }
};
