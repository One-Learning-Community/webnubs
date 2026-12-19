<?php

namespace App\Grout\Authoring;

use App\Models\WidgetTheme;

/**
 * The host's theme for one widget, as the author page's Theme section starts from it. The
 * preview's viewer inputs are the package's ViewerInputs, built in AuthorController.
 */
final readonly class AuthoringViewerInputs
{
    /**
     * The host's theme for one widget by its logical path: its values and whether authors' values
     * are let through. No row: no values, and authors may theme it.
     *
     * @return array{values: array<string, string>, authorTheming: bool}
     */
    public function hostTheme(string $path): array
    {
        $theme = WidgetTheme::where('path', $path)->first();

        return $theme === null
            ? ['values' => [], 'authorTheming' => true]
            : ['values' => $theme->values, 'authorTheming' => $theme->author_theming];
    }
}
