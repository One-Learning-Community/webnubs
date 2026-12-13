<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The delivery tables: learner state, learning events, state incidents and access tokens.
 *
 * `content_id` is the host's own string id for a published content; no foreign key, since the
 * package does not know what table (if any) holds a host's content.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('webnubs_learner_states', function (Blueprint $table) {
            $table->id();
            $table->string('learner_key', 64);
            $table->string('content_id', 255);
            $table->string('widget_id', 255);
            $table->json('value');
            $table->timestamps();

            $table->unique(['learner_key', 'content_id', 'widget_id']);
        });

        Schema::create('webnubs_learning_events', function (Blueprint $table) {
            $table->id();
            $table->string('learner_key', 64);
            $table->string('content_id', 255);
            $table->string('widget_id', 255)->nullable();
            $table->string('verb', 100);
            $table->json('event');
            $table->timestamp('created_at')->useCurrent();

            $table->index(['learner_key', 'content_id', 'id']);
        });

        Schema::create('webnubs_state_incidents', function (Blueprint $table) {
            $table->id();
            $table->string('learner_key', 64);
            $table->string('content_id', 255);
            $table->string('widget_id', 255);
            $table->string('kind', 32);
            $table->string('source', 32)->nullable();
            $table->string('code', 32)->nullable();
            $table->string('reason', 255)->nullable();
            $table->json('detail')->nullable();
            $table->timestamp('created_at')->useCurrent();
            $table->index(['learner_key', 'content_id']);
        });

        Schema::create('webnubs_access_tokens', function (Blueprint $table) {
            $table->id();
            $table->string('token_hash', 64)->unique();
            $table->string('learner_key', 64);
            $table->string('content_id', 255);
            $table->timestamp('expires_at')->index();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('webnubs_access_tokens');
        Schema::dropIfExists('webnubs_state_incidents');
        Schema::dropIfExists('webnubs_learning_events');
        Schema::dropIfExists('webnubs_learner_states');
    }
};
