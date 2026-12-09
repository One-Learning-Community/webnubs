<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Adds `conformance`: true only for the content instances the host conformance tier's probe is
 * mounted in (ConformanceContentSeeder). Every existing row is real content, so the default is
 * false and nothing else about those rows changes.
 *
 * The column is what ContentInstance's global scope reads to hide these rows unless
 * `grout.conformance.enabled` is strictly true, and what the content index filters on so they
 * never appear among real content.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('content_instances', function (Blueprint $table) {
            $table->boolean('conformance')->default(false)->after('schema_version');
        });
    }

    public function down(): void
    {
        Schema::table('content_instances', function (Blueprint $table) {
            $table->dropColumn('conformance');
        });
    }
};
