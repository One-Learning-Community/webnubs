<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The prebuilt runtime and player sets this host holds. A set is immutable and named by its
 * `build` digest; `active` marks the one build of each kind that pages map.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('webnubs_prebuilt_sets', function (Blueprint $table) {
            $table->id();
            $table->string('kind');
            $table->char('build', 16);
            $table->string('disk');
            $table->string('path');
            $table->json('manifest');
            $table->boolean('active')->default(false);
            $table->timestamps();

            $table->unique(['kind', 'build']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('webnubs_prebuilt_sets');
    }
};
