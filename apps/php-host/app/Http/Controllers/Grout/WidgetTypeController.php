<?php

namespace App\Http\Controllers\Grout;

use App\Grout\Authoring\AuthoringFiles;
use App\Grout\Authoring\AuthoringViewerInputs;
use App\Grout\Authoring\ContentComposer;
use App\Grout\Authoring\EditorModuleReference;
use App\Grout\Authoring\WidgetName;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use InvalidArgumentException;
use WebNubs\Laravel\Delivery\Content\ModuleReferences;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * The editor's `loadWidget(module)` on this host: `GET /author/widget-type?module=<key>`, where
 * the key is what the editor keys a widget type by, the module URL an entry's `{url, integrity}`
 * carries (the same value the page's `widgetTypes` lists) or, for an entry still stored as a
 * bare logical path, that path. The module travels as a query value because it is a URL.
 *
 * Answers `{module: {path, configVersion, customFieldTags, reference, name}, files: {authoring, formSchema,
 * catalog, migrations}, tokens}`: the installed facts, same-origin digest-bearing URLs for the
 * authoring files (upgrade steps are loaded as code, so never another origin), and the Theme
 * section's inputs, or null when the widget declares no tokens. 404 for a module that is not
 * installed or offers no editor (no form schema, FORM-001). Behind AuthoringEnabled.
 */
class WidgetTypeController extends Controller
{
    public function __invoke(
        Request $request,
        AuthoringFiles $files,
        ModuleReferences $references,
        EditorModuleReference $editorReference,
        AuthoringViewerInputs $viewer,
        ContentComposer $composer,
    ): JsonResponse {
        $key = $request->query('module');
        if (! is_string($key) || $key === '') {
            abort(404);
        }
        $module = self::find($key, $references) ?? abort(404);

        $formSchema = $module->config_version === null ? null : $files->file($module, FileRole::FormSchema);
        if ($formSchema === null) {
            abort(404);
        }
        $catalog = $files->file($module, FileRole::Catalog, app()->getLocale());
        $migrations = $files->file($module, FileRole::Migrations);
        $authoring = $files->file($module, FileRole::AuthoringModule);
        $declarations = $module->tokens ?? [];
        $host = $viewer->hostTheme($module->path);

        return response()->json([
            'module' => [
                'path' => $module->path,
                'configVersion' => $module->config_version,
                // AUTHORING-004: the descriptor's authoring.elements; with none it is an empty set.
                'customFieldTags' => $module->custom_field_tags ?? [],
                'reference' => $editorReference->for($module),
                // Names an entry pinned to a version the page's widgetTypes does not list.
                'name' => app(WidgetName::class)->of($module, app()->getLocale()),
            ],
            'files' => [
                'formSchema' => $files->url($formSchema),
                'catalog' => $catalog === null ? null : $files->url($catalog),
                'migrations' => $migrations === null ? null : $files->url($migrations),
                // The widget's custom field classes, which the editor registers (AUTHORING-005).
                'authoring' => $authoring === null ? null : $files->url($authoring),
            ],
            'tokens' => $declarations === [] ? null : [
                'declarations' => $declarations,
                'values' => (object) [],
                'host' => (object) $host['values'],
                'authorTheming' => $host['authorTheming'],
                'group' => $composer->slotBearing($module),
            ],
        ]);
    }

    /** The installed module a key names: a current logical path, else the version whose URL it is. */
    private static function find(string $key, ModuleReferences $references): ?InstalledModule
    {
        $current = InstalledModule::current()->where('path', $key)->first();
        if ($current !== null) {
            return $current;
        }
        foreach (InstalledModule::query()->orderByDesc('is_current')->get() as $row) {
            try {
                if ($references->for($row)['url'] === $key) {
                    return $row;
                }
            } catch (InvalidArgumentException) { // no served path, so no URL
            }
        }

        return null;
    }
}
