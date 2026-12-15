<?php

namespace App\Http\Controllers\Grout;

use App\Grout\Authoring\AuthoringFiles;
use App\Grout\Authoring\AuthoringViewerInputs;
use App\Grout\Authoring\EntryPublisher;
use App\Grout\Authoring\PublishUnavailable;
use App\Grout\Authoring\TokenShape;
use App\Grout\Authoring\WidgetName;
use App\Grout\Runtime\RuntimeBuilds;
use App\Grout\Runtime\RuntimeNotBuilt;
use App\Http\Controllers\Controller;
use App\Models\ContentInstance;
use Illuminate\Contracts\View\View;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use JsonException;
use stdClass;
use WebNubs\Laravel\Delivery\Page\CspNonce;
use WebNubs\Laravel\Delivery\Page\ModuleNotInstalled;
use WebNubs\Laravel\Delivery\Page\RuntimeImportMap;
use WebNubs\Laravel\Delivery\Page\SubresourceIntegrity;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Delivery\Content\ModuleReferences;
use WebNubs\Laravel\Delivery\Content\ModuleResolver;
use WebNubs\Laravel\Registry\Models\InstalledModule;
use WebNubs\Laravel\Registry\Models\InstalledModuleFile;

/**
 * The author page: one widget entry of an existing ContentInstance, edited in the studio form
 * and published (D-05, D-08). Every route here sits behind AuthoringEnabled (D-10).
 *
 * `show` serves the page: the render path's own import map (nonced), the studio build's one
 * module script under its digest directory, and an inert JSON data block carrying the entry,
 * the installed module's facts, digest-bearing URLs for its authoring files, the save URL and
 * the CSRF token, and the preview's viewer inputs (AuthoringViewerInputs::previewFor). It never
 * asks the package for the PUBLISHED content's inputs, which refuse an entry whose
 * configVersion differs from the installed schema's (MIGRATE-035): the author page is exactly
 * where such an entry is migrated (MIGRATE-033, MIGRATE-045).
 *
 * `update` is the save. Its order, which is FormRoot's and 13-migrations.md's (the two gates
 * ask different questions): the body's shape; the configVersion (MIGRATE-037); needs-attention
 * (MIGRATE-044) and then validation (FORM-026), both re-run in node with the browser's own
 * functions against the form schema's bytes re-verified against the install record; then one
 * transaction that replaces the one entry's config and configVersion together. Everything after
 * the body's shape is EntryPublisher's, which the conformance tier's authoring adapter shares. A
 * check that cannot run answers 503 and writes nothing.
 *
 * Every verdict about the content is HTTP 200 with `{ok:false, reason, problems}`; a 4xx is only
 * for a request that is not a save at all (404 nothing to edit, 413 too large, 419 no CSRF
 * token, 422 not a `{config, configVersion}` body).
 */
class AuthorController extends Controller
{
    /** The most bytes a save body may have. */
    public const MAX_BODY_BYTES = 1048576;

    /** The deepest JSON a save body may nest. */
    public const MAX_DEPTH = 64;

    public function show(
        ContentInstance $content,
        string $widget,
        AuthoringFiles $files,
        RuntimeImportMap $importMap,
        CspNonce $nonce,
        AuthoringViewerInputs $viewer,
        SubresourceIntegrity $integrity,
    ): View|Response {
        [$entry, $module, $formSchema] = $this->resolve($content, $widget, $files);

        /** @var RuntimeBuilds $studio */
        $studio = app('grout.studio.builds');
        try {
            $build = $studio->active();
        } catch (RuntimeNotBuilt) {
            return response(
                'The Grout author page has not been built on this host. Run `php artisan grout:studio`.',
                503,
                ['Content-Type' => 'text/plain; charset=utf-8'],
            );
        }
        $studioBase = config('grout.public_path').'/'.$studio->runtimeDir()."/{$build}";

        $host = $viewer->hostTheme($module->path);
        $locale = app()->getLocale();
        $catalog = $files->file($module, FileRole::Catalog, $locale);
        $migrations = $files->file($module, FileRole::Migrations);

        return view('author.show', [
            'content' => $content,
            'hasDraft' => $content->hasDraft(),
            'widgetId' => $entry['widgetId'],
            'moduleTitle' => app(WidgetName::class)->of($module, $locale),
            'importMap' => $importMap->forPage(),
            'nonce' => $nonce->value(),
            'studioScript' => asset("{$studioBase}/studio.js"),
            'studioStyle' => asset("{$studioBase}/studio.css"),
            // INTEGRITY-004, as the import map does: null (no attribute) if the build lacks the file.
            'studioIntegrity' => $integrity->forFile($studio->fileOf($build, 'studio.js')),
            'studioStyleIntegrity' => $integrity->forFile($studio->fileOf($build, 'studio.css')),
            'data' => [
                'content' => ['contentInstanceId' => $content->public_id, 'title' => $content->title],
                'widget' => [
                    'widgetId' => $entry['widgetId'],
                    'module' => $entry['module'],
                    'config' => $entry['config'] ?? null,
                    'configVersion' => $entry['configVersion'] ?? null,
                ],
                'module' => [
                    'path' => $module->path,
                    'configVersion' => $module->config_version,
                    // AUTHORING-004: no element manifest installed is an empty set, never a permissive one.
                    'customFieldTags' => $module->custom_field_tags ?? [],
                ],
                'files' => [
                    'formSchema' => $files->url($formSchema),
                    'catalog' => $catalog === null ? null : $files->url($catalog),
                    'migrations' => $migrations === null ? null : $files->url($migrations),
                ],
                'locale' => $locale,
                'save' => [
                    'url' => route('author.widget.update', ['content' => $content, 'widget' => $entry['widgetId']]),
                    'csrfToken' => csrf_token(),
                ],
                'contentUrl' => route('content.show', $content),
                // D-09: what the preview hands the runtime viewer. A container's children are
                // compared under MIGRATE-035 here exactly as the render path compares them.
                'preview' => $viewer->previewFor($content, $entry['widgetId']),
                // The Theme section (ENVELOPE-036..039): the widget's declared tokens, the entry's
                // own values, the host's values it starts from, whether the host lets authors'
                // values through, and whether this entry themes a group (a container).
                'tokens' => [
                    'declarations' => $module->tokens ?? [],
                    'values' => (object) (array) ($entry['tokens'] ?? []),
                    'host' => (object) $host['values'],
                    'authorTheming' => $host['authorTheming'],
                    'group' => is_array($entry['slots'] ?? null) && array_is_list($entry['slots']),
                ],
            ],
        ]);
    }

    public function update(
        ContentInstance $content,
        string $widget,
        Request $request,
        AuthoringFiles $files,
        EntryPublisher $publisher,
    ): JsonResponse {
        [$entry, $module, $formSchema] = $this->resolve($content, $widget, $files);

        $raw = $request->getContent();
        if (strlen($raw) > self::MAX_BODY_BYTES) {
            return response()->json(['ok' => false, 'reason' => 'too-large'], 413);
        }

        // Object mode (R11): Laravel's own JSON input is assoc-decoded, where `{}` becomes `[]`.
        try {
            $body = json_decode($raw, false, self::MAX_DEPTH, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            $body = null;
        }
        if (! $body instanceof stdClass
            || ! (self::hasExactly($body, ['config', 'configVersion']) || self::hasExactly($body, ['config', 'configVersion', 'tokens']))
            || ! is_int($body->configVersion)
            || (property_exists($body, 'tokens') && (! $body->tokens instanceof stdClass || ! TokenShape::valid($body->tokens)))) {
            return response()->json(['ok' => false, 'reason' => 'malformed'], 422);
        }

        // The gates and the one write are EntryPublisher's, shared with the conformance tier's
        // authoring adapter. The schema bytes are verified lazily, after the configVersion gate.
        try {
            $result = $publisher->publish(
                $content,
                $entry['widgetId'],
                $body->config,
                $body->configVersion,
                $module->config_version,
                $module->path,
                fn () => $files->verifiedBytes($formSchema),
                $body->tokens ?? null,
                app(ModuleReferences::class)->for($module),
            );
        } catch (PublishUnavailable $e) { // a ContentCheckFailed, or bytes that no longer match their install record
            report($e->getPrevious() ?? $e);

            return response()->json(['ok' => false, 'reason' => 'unavailable'], 503);
        }

        return $result['ok']
            ? response()->json(['ok' => true])
            : self::refused($result['reason'], $result['problems']);
    }

    /**
     * The entry, its installed module and the module's form-schema row, or 404 when there is
     * nothing to edit. A module named but not installed is the render path's 503.
     *
     * @return array{0: array<string, mixed>, 1: InstalledModule, 2: InstalledModuleFile}
     */
    private function resolve(ContentInstance $content, string $widgetId, AuthoringFiles $files): array
    {
        // The authoring copy (quick task 260928-g4h, R3): the draft when one exists, so an entry
        // added by composition can be opened and configured; otherwise `widgets`, as before.
        $widgets = $content->authoringWidgets();
        $index = self::indexOf($widgets, $widgetId) ?? abort(404);
        $entry = $widgets[$index];

        if (! is_string($entry['module'] ?? null) && ! is_array($entry['module'] ?? null) && ! is_object($entry['module'] ?? null)) {
            abort(404);
        }
        $module = app(ModuleResolver::class)->resolve($entry['module'])
            ?? throw new ModuleNotInstalled(is_string($entry['module']) ? $entry['module'] : (string) json_encode($entry['module']), $widgetId);

        // FORM-001: a widget may ship no form schema, and then it offers no editor.
        $formSchema = $module->config_version === null ? null : $files->file($module, FileRole::FormSchema);
        if ($formSchema === null) {
            abort(404, "Widget \"{$widgetId}\" offers no editor: its module was installed without a form schema.");
        }

        return [$entry, $module, $formSchema];
    }

    /** @param list<array<string, mixed>> $widgets */
    private static function indexOf(array $widgets, string $widgetId): ?int
    {
        foreach ($widgets as $i => $widget) {
            if (($widget['widgetId'] ?? null) === $widgetId) {
                return $i;
            }
        }

        return null;
    }

    /** @param list<string> $keys */
    private static function hasExactly(stdClass $object, array $keys): bool
    {
        $have = array_keys(get_object_vars($object));
        sort($have);
        sort($keys);

        return $have === $keys;
    }

    /** @param list<array{pointer: string, message: string}> $problems */
    private static function refused(string $reason, array $problems): JsonResponse
    {
        return response()->json(['ok' => false, 'reason' => $reason, 'problems' => $problems]);
    }
}
