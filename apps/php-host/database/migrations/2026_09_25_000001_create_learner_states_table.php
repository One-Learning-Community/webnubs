<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * One row per (learner, content, widget). `value` holds the canonical JSON text the
     * whole-attempt measure is computed over (App\Grout\State\AttemptRecord).
     */
    public function up(): void
    {
        Schema::create('learner_states', function (Blueprint $table) {
            $table->id();
            $table->string('learner_key', 64);
            $table->foreignId('content_instance_id')->constrained();
            $table->string('widget_id', 255);
            $table->json('value');
            $table->timestamps();

            $table->unique(['learner_key', 'content_instance_id', 'widget_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('learner_states');
    }
};
