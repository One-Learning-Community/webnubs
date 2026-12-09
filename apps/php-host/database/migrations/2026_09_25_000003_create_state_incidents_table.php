<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Where a refused write (STATE-018) or a widget-reported discard (STATE-007) lands so an
     * operator can retrieve it. `kind` is `write_refused` or `discarded`.
     */
    public function up(): void
    {
        Schema::create('state_incidents', function (Blueprint $table) {
            $table->id();
            $table->string('learner_key', 64);
            $table->foreignId('content_instance_id')->constrained();
            $table->string('widget_id', 255);
            $table->string('kind', 32);
            $table->string('code', 32)->nullable();
            $table->string('reason', 255)->nullable();
            $table->json('detail')->nullable();
            $table->timestamp('created_at')->useCurrent();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('state_incidents');
    }
};
