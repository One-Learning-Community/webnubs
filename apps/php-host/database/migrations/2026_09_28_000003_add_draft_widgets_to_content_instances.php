<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Adds `draft_widgets`: the composition page's working copy of one content instance's widget
 * list (quick task 260928-g4h, R2).
 *
 *  - NULL means no pending composition: the authoring copy is `widgets`, and part 2's author
 *    page edits `widgets` directly, exactly as before this column existed.
 *  - `[]` means a draft with no widgets, which is a different fact: new content starts there.
 *
 * Learners never see this column. The render path, the state and event routes, the operator
 * page and the conformance tier read `widgets` only; Publish copies the draft into `widgets` in
 * one transaction after its gates pass (MIGRATE-044, FORM-026, MIGRATE-035) and nulls it.
 *
 * Nullable with no default, so adding it rewrites no existing row.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('content_instances', function (Blueprint $table) {
            $table->json('draft_widgets')->nullable()->after('widgets');
        });
    }

    public function down(): void
    {
        Schema::table('content_instances', function (Blueprint $table) {
            $table->dropColumn('draft_widgets');
        });
    }
};
