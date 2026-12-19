<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The viewer's own record of what it observed, and the result it reported for each placed entry.
 *
 * The record is one per learner and content, not a row in `webnubs_learner_states`: that table is
 * keyed by widget id, and a widget id may be any non-empty string (ENVELOPE-007), so no widget id is
 * free for the host to borrow. The results table is what lets a host show a container's grade,
 * which is the viewer's arithmetic (CONTAINER-009) and is reported by no widget.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('webnubs_host_records', function (Blueprint $table) {
            $table->id();
            $table->string('learner_key', 64);
            $table->string('content_id', 255);
            $table->json('value');
            $table->timestamps();

            $table->unique(['learner_key', 'content_id']);
        });

        Schema::create('webnubs_placement_results', function (Blueprint $table) {
            $table->id();
            $table->string('learner_key', 64);
            $table->string('content_id', 255);
            $table->string('widget_id', 255);
            $table->string('score_state', 8);
            $table->decimal('score_value', 8, 6)->nullable();
            $table->boolean('ungradable');
            $table->boolean('attempted');
            $table->boolean('responded');
            $table->boolean('complete');
            $table->timestamps();

            // Named, because the generated name is 66 characters and MySQL allows 64.
            $table->unique(['learner_key', 'content_id', 'widget_id'], 'webnubs_placement_results_learner_content_widget_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('webnubs_placement_results');
        Schema::dropIfExists('webnubs_host_records');
    }
};
