<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * One row per event the viewer handed the adapter. `widget_id` is nullable because an
     * event the viewer did not attribute is stored unattributed, never misattributed.
     */
    public function up(): void
    {
        Schema::create('learning_events', function (Blueprint $table) {
            $table->id();
            $table->string('learner_key', 64);
            $table->foreignId('content_instance_id')->constrained();
            $table->string('widget_id', 255)->nullable();
            $table->string('verb', 100);
            $table->json('event');
            $table->timestamp('created_at')->useCurrent();

            $table->index(['learner_key', 'content_instance_id', 'id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('learning_events');
    }
};
