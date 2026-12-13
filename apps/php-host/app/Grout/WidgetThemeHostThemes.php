<?php

namespace App\Grout;

use App\Models\WidgetTheme;
use Illuminate\Support\Collection;
use WebNubs\Laravel\Delivery\Page\HostThemes;

/**
 * createViewer's `tokens` option (ENVELOPE-038): each installed module's host theme from
 * `widget_themes`, keyed by the module's digest like the manifest. Only modules with a theme.
 * An object, as is each `values`, even when empty: the viewer refuses a list (`[]` is what an
 * empty PHP array encodes to).
 */
final class WidgetThemeHostThemes implements HostThemes
{
    public function for(Collection $installed): object
    {
        $themes = [];
        foreach (WidgetTheme::whereIn('path', $installed->keys())->get() as $theme) {
            $themes[(string) $installed->get($theme->path)->integrity] = [
                'values' => (object) $theme->values,
                'authorTheming' => $theme->author_theming,
            ];
        }

        return (object) $themes;
    }
}
