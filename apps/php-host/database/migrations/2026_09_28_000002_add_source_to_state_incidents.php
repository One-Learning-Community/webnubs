<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Adds `source`: who established an incident. NULL is every incident this host recorded before
 * the column existed and every one it records itself: the store's own refused writes, and the
 * discards a widget reports. `client-reported` marks a write the browser's viewer refused before
 * the request reached the server (STATE-018, F-57), so an operator can tell a browser's report
 * from a refusal the server observed.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('state_incidents', function (Blueprint $table) {
            $table->string('source', 32)->nullable()->after('kind');
        });
    }

    public function down(): void
    {
        Schema::table('state_incidents', function (Blueprint $table) {
            $table->dropColumn('source');
        });
    }
};
