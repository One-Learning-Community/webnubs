<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Adds the envelope's `metadata` (02-content-envelope.md: `metadata.assets` and the rest) beside
 * `widgets`, and its working copy `draft_metadata` beside `draft_widgets`. The author page's one
 * editor saves the whole document, `{widgets, metadata?}`, as the draft; Publish copies both.
 *
 * Nullable with no default, so adding them rewrites no existing row. NULL `metadata` is a
 * document without metadata. NULL `draft_metadata` with a draft is a draft without metadata.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('content_instances', function (Blueprint $table) {
            $table->json('metadata')->nullable()->after('widgets');
            $table->json('draft_metadata')->nullable()->after('draft_widgets');
        });
    }

    public function down(): void
    {
        Schema::table('content_instances', function (Blueprint $table) {
            $table->dropColumn(['metadata', 'draft_metadata']);
        });
    }
};
