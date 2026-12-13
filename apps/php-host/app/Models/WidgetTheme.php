<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * The host's theme for one widget, set on the Widgets page (WidgetThemeController).
 *
 * @property string $path the module's logical path, as `webnubs_installed_modules.path` and content name it
 * @property array<string, string> $values token name => value, applied under every author's (ENVELOPE-038)
 * @property bool $author_theming false: authors' values for this widget are declined
 */
class WidgetTheme extends Model
{
    protected $fillable = ['path', 'values', 'author_theming'];

    protected function casts(): array
    {
        return [
            'values' => 'array',
            'author_theming' => 'boolean',
        ];
    }
}
