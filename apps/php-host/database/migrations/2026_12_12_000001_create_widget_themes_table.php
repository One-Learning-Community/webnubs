<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The host's theme for a widget (ENVELOPE-038): the token values it sets under every author's,
 * and whether it lets authors' values through. Keyed by the module's logical path, not by an
 * install row, so a reinstall at a new version keeps the host's branding.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('widget_themes', function (Blueprint $table) {
            $table->id();
            $table->string('path')->unique();
            $table->json('values');
            $table->boolean('author_theming')->default(true);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('widget_themes');
    }
};
