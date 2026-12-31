<?php

namespace App\Http\Controllers\Grout;

use App\Grout\Runtime\RuntimeBuilds;
use App\Grout\Runtime\RuntimeNotBuilt;
use App\Http\Controllers\Controller;
use App\Models\WidgetTheme;
use Illuminate\Contracts\View\View;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use JsonException;
use stdClass;
use WebNubs\Laravel\Authoring\ThemeValues;
use WebNubs\Laravel\Authoring\WidgetName;
use WebNubs\Laravel\Delivery\Page\CspNonce;
use WebNubs\Laravel\Delivery\Page\RuntimeImportMap;
use WebNubs\Laravel\Delivery\Page\SubresourceIntegrity;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * The Widgets page: the host's theme for each installed widget (ENVELOPE-038), the token values
 * it sets under every author's and whether authors' values are let through. Stored in
 * widget_themes by the module's logical path, so a reinstall at a new version keeps it.
 *
 * `index` serves the page from the studio build (WidgetsPage.vue), with the render path's import
 * map as the author page has it (the bundle's one entry also mounts the author page), and an inert
 * data block: every installed widget, by title, with its declared tokens and its theme.
 *
 * `update` is one widget's save: exactly `{path, values, authorTheming}`. The server checks shape
 * only (the package's ThemeValues), as a content save does; whether a value suits its token's syntax is the
 * page's check and, finally, the viewer's, which ignores one that does not. A name the installed
 * version does not declare is kept: a later version may declare it.
 *
 * Every route here sits behind AuthoringEnabled (D-10): there is no authentication.
 */
class WidgetThemeController extends Controller
{
    public function index(RuntimeImportMap $importMap, CspNonce $nonce, SubresourceIntegrity $integrity): View|Response
    {
        /** @var RuntimeBuilds $studio */
        $studio = app('grout.studio.builds');
        try {
            $build = $studio->active();
        } catch (RuntimeNotBuilt) {
            return response(
                'The Grout studio has not been built on this host. Run `php artisan grout:studio`.',
                503,
                ['Content-Type' => 'text/plain; charset=utf-8'],
            );
        }
        $studioBase = config('grout.public_path').'/'.$studio->runtimeDir()."/{$build}";

        $themes = WidgetTheme::all()->keyBy('path');
        $names = app(WidgetName::class);
        $locale = app()->getLocale();
        $widgets = InstalledModule::current()->orderBy('path')->get()
            ->map(function (InstalledModule $module) use ($themes, $names, $locale) {
                $theme = $themes->get($module->path);

                return [
                    'path' => $module->path,
                    // FORM-043: the widget's own name, else its installed title.
                    'title' => $names->of($module, $locale),
                    'declarations' => $module->tokens ?? [],
                    'values' => (object) ($theme?->values ?? []),
                    'authorTheming' => $theme?->author_theming ?? true,
                ];
            })
            // By the name shown, then the path: what a person scanning the list reads.
            ->sort(fn (array $a, array $b) => strcasecmp($a['title'], $b['title']) ?: strcmp($a['path'], $b['path']))
            ->values()
            ->all();

        return view('author.widgets', [
            'importMap' => $importMap->forPage(),
            'nonce' => $nonce->value(),
            'studioScript' => asset("{$studioBase}/studio.js"),
            'studioStyle' => asset("{$studioBase}/studio.css"),
            'studioIntegrity' => $integrity->forFile($studio->fileOf($build, 'studio.js')),
            'studioStyleIntegrity' => $integrity->forFile($studio->fileOf($build, 'studio.css')),
            'data' => [
                'widgets' => $widgets,
                'save' => ['url' => route('author.widgets.theme'), 'csrfToken' => csrf_token()],
            ],
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $raw = $request->getContent();
        if (strlen($raw) > AuthorController::MAX_BODY_BYTES) {
            return response()->json(['ok' => false, 'reason' => 'too-large'], 413);
        }

        try {
            $body = json_decode($raw, false, AuthorController::MAX_DEPTH, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            $body = null;
        }
        if (! $body instanceof stdClass
            || ! self::hasExactly($body)
            || ! is_string($body->path)
            || ! $body->values instanceof stdClass
            || ! ThemeValues::valid($body->values)
            || ! is_bool($body->authorTheming)) {
            return response()->json(['ok' => false, 'reason' => 'malformed'], 422);
        }

        if (! InstalledModule::current()->where('path', $body->path)->exists()) {
            return response()->json(['ok' => false, 'reason' => 'not-installed'], 422);
        }

        WidgetTheme::updateOrCreate(
            ['path' => $body->path],
            ['values' => get_object_vars($body->values), 'author_theming' => $body->authorTheming],
        );

        return response()->json(['ok' => true]);
    }

    private static function hasExactly(stdClass $body): bool
    {
        $have = array_keys(get_object_vars($body));
        sort($have);

        return $have === ['authorTheming', 'path', 'values'];
    }
}
