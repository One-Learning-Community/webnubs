<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Where a widget was installed from, when it came from a registry: the registry's URL and the
 * package name. Both stay null for a widget installed from a tarball or a folder.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('webnubs_installed_modules', function (Blueprint $table) {
            $table->string('origin_registry')->nullable()->after('version');
            $table->string('origin_package')->nullable()->after('origin_registry');
        });
    }

    public function down(): void
    {
        Schema::table('webnubs_installed_modules', function (Blueprint $table) {
            $table->dropColumn(['origin_registry', 'origin_package']);
        });
    }
};
