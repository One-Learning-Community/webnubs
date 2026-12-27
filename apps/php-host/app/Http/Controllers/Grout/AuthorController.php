<?php

namespace App\Http\Controllers\Grout;

use App\Grout\Authoring\ContentCheckFailed;
use App\Grout\Authoring\ContentComposer;
use App\Grout\Authoring\EditorModuleReference;
use App\Grout\Authoring\PublishUnavailable;
use App\Grout\Authoring\WidgetName;
use App\Grout\Runtime\RuntimeBuilds;
use App\Grout\Runtime\RuntimeNotBuilt;
use App\Http\Controllers\Controller;
use App\Http\Controllers\PlaceholderImageController;
use App\Models\ContentInstance;
use Database\Seeders\AudioDemoSeeder;
use Database\Seeders\VideoFileDemoSeeder;
use Database\Seeders\ConformanceContentSeeder;
use Illuminate\Contracts\View\View;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use InvalidArgumentException;
use JsonException;
use stdClass;
use WebNubs\Laravel\Delivery\Content\ModuleReferences;
use WebNubs\Laravel\Delivery\Page\CspNonce;
use WebNubs\Laravel\Delivery\Page\ModuleNotInstalled;
use WebNubs\Laravel\Delivery\Page\RuntimeImportMap;
use WebNubs\Laravel\Delivery\Page\SubresourceIntegrity;
use WebNubs\Laravel\Delivery\Page\ViewerInputs;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * The author page: one @webnubs/editor on a whole content instance, children and grandchildren
 * included (nested containers, part 2). Every route here sits behind AuthoringEnabled (D-10).
 *
 * `show` serves the page: the render path's own import map (nonced), the studio build's one
 * module script under its digest directory, and an inert JSON data block carrying the authoring
 * copy (`{widgets, metadata?}`), the widget types an author may add, the preview's viewer inputs
 * (covering every current module, so a type added in the editor previews), and the URLs the page
 * saves, publishes and loads widget types through.
 *
 * `save` takes the editor's whole document, `{content: {widgets, metadata?}}`, and hands it to
 * ContentComposer::save, which checks it whole and writes the draft. Every verdict about the
 * content is HTTP 200: `{ok: true}` or `{ok: false, reason: "invalid", rule, message, problems}`
 * with whole-document pointers. A 4xx is only for a request that is not a save at all (404
 * nothing to edit, 413 too large, 419 no CSRF token, 422 not the save's shape). A check that
 * cannot run answers 503 and writes nothing.
 */
class AuthorController extends Controller
{
    /** The most bytes a save body may have. */
    public const MAX_BODY_BYTES = 1048576;

    /** The deepest JSON a save body may nest. */
    public const MAX_DEPTH = 64;

    public function show(
        ContentInstance $content,
        RuntimeImportMap $importMap,
        CspNonce $nonce,
        ViewerInputs $inputs,
        SubresourceIntegrity $integrity,
        ModuleReferences $references,
        EditorModuleReference $editorReferences,
        ContentComposer $composer,
    ): View|Response {
        self::editable($content);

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

        $locale = app()->getLocale();
        $widgets = self::pinned($content->authoringWidgets(), $editorReferences);
        $metadata = $content->authoringMetadata();

        return view('author.show', [
            'content' => $content,
            'hasDraft' => $content->hasDraft(),
            'importMap' => $importMap->forPage(),
            'nonce' => $nonce->value(),
            'studioScript' => asset("{$studioBase}/studio.js"),
            'studioStyle' => asset("{$studioBase}/studio.css"),
            // INTEGRITY-004, as the import map does: null (no attribute) if the build lacks the file.
            'studioIntegrity' => $integrity->forFile($studio->fileOf($build, 'studio.js')),
            'studioStyleIntegrity' => $integrity->forFile($studio->fileOf($build, 'studio.css')),
            'data' => [
                'title' => $content->title,
                // Entries are string-keyed arrays and encode as objects; `{}` configs stay objects.
                'content' => ['widgets' => $widgets, ...($metadata === null ? [] : ['metadata' => $metadata])],
                'widgetTypes' => self::widgetTypes($references, $composer, $locale),
                'locale' => $locale,
                'preview' => self::preview($content, $widgets, $inputs),
                'save' => ['url' => route('author.content.save', $content), 'csrfToken' => csrf_token()],
                'publish' => ['url' => route('author.compose.publish', $content)],
                // Discard goes back to the published copy; content never published has none, and
                // discarding its draft would leave it empty with nothing on the page to add a widget.
                'discard' => $content->widgets === [] ? null : ['url' => route('author.compose.discard', $content)],
                'hasDraft' => $content->hasDraft(),
                'widgetTypeUrl' => route('author.widget-type'),
                'contentUrl' => route('content.show', $content),
                // What "Choose an asset" offers: this host's own placeholder image, on an audio
                // field its one demo recording, and on a video field its one demo video with the
                // caption files made for it. Only where their addresses are https,
                // because an asset field accepts no other (FORM-024).
                'placeholder' => request()->isSecure()
                    ? [
                        'url' => url('/placeholder'),
                        'maxSide' => PlaceholderImageController::MAX_SIDE,
                        'recording' => url(AudioDemoSeeder::AUDIO),
                        'video' => url(VideoFileDemoSeeder::VIDEO),
                        'captions' => [
                            'en' => url(VideoFileDemoSeeder::CAPTIONS_EN),
                            'es' => url(VideoFileDemoSeeder::CAPTIONS_ES),
                        ],
                    ]
                    : null,
            ],
        ]);
    }

    public function save(ContentInstance $content, Request $request, ContentComposer $composer): JsonResponse
    {
        self::editable($content);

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
        $document = $body instanceof stdClass && array_keys(get_object_vars($body)) === ['content'] ? $body->content : null;
        if (! $document instanceof stdClass) {
            return self::malformed();
        }
        $keys = array_keys(get_object_vars($document));
        sort($keys);
        if (! in_array($keys, [['widgets'], ['metadata', 'widgets']], true)
            || ! is_array($document->widgets) || ! array_is_list($document->widgets)
            || (property_exists($document, 'metadata') && ! $document->metadata instanceof stdClass)) {
            return self::malformed();
        }
        $widgets = [];
        foreach ($document->widgets as $entry) {
            if (! $entry instanceof stdClass) {
                return self::malformed();
            }
            $widgets[] = get_object_vars($entry);
        }

        try {
            $result = $composer->save($content, $widgets, $document->metadata ?? null);
        } catch (ContentCheckFailed|PublishUnavailable $e) {
            report($e->getPrevious() ?? $e);

            return response()->json(['ok' => false, 'reason' => 'unavailable'], 503);
        }

        return $result['ok']
            ? response()->json(['ok' => true])
            : response()->json([
                'ok' => false,
                'reason' => 'invalid',
                'rule' => $result['rule'],
                'message' => $result['message'],
                'problems' => $result['problems'],
            ]);
    }

    /**
     * The widgets an author may add, as the editor's `widgetTypes` (`{module, name, package,
     * container}`): every installed module with a form schema except the conformance probe, by
     * name. `module` is the module's URL, the key `loadWidget` and an entry's `module.url` share.
     *
     * @return list<array{module: string, name: string, package: string, container: bool}>
     */
    private static function widgetTypes(ModuleReferences $references, ContentComposer $composer, string $locale): array
    {
        $names = app(WidgetName::class);
        $types = [];
        foreach (InstalledModule::current()->where('path', '!=', ConformanceContentSeeder::MODULE)->whereNotNull('config_version')->get() as $row) {
            try {
                $url = $references->for($row)['url'];
            } catch (InvalidArgumentException) {
                continue;
            }
            $types[] = ['module' => $url, 'name' => $names->of($row, $locale), 'package' => $row->name, 'container' => $composer->slotBearing($row)];
        }
        usort($types, fn (array $a, array $b) => strcasecmp($a['name'], $b['name']) ?: strcmp($a['module'], $b['module']));

        return $types;
    }

    /**
     * What the preview hands the viewer: the render path's origins, manifest and host themes,
     * covering every current module (a type added in the editor previews) and any older version
     * an entry is pinned to. No MIGRATE-035 comparison: the editor is where an entry is migrated.
     *
     * @param  list<array<string, mixed>>  $widgets
     * @return array{origins: array<string, string>, manifest: array<string, mixed>, tokens: object, contentInstanceId: string}
     */
    private static function preview(ContentInstance $content, array $widgets, ViewerInputs $inputs): array
    {
        try {
            $resolved = $inputs->forEntries($content->public_id, $content->schema_version, $widgets, false);
        } catch (ModuleNotInstalled) { // the editor names that entry; the rest still previews
            $resolved = $inputs->forEntries($content->public_id, $content->schema_version, [], false);
        }

        // The conformance probe is test equipment, never a widget an author adds or previews.
        $probe = InstalledModule::where('path', ConformanceContentSeeder::MODULE)->get()->map(fn (InstalledModule $m) => (string) $m->integrity)->all();

        return [
            'origins' => $resolved['origins'],
            'manifest' => array_diff_key($resolved['manifest'], array_flip($probe)),
            'tokens' => $resolved['tokens'],
            'contentInstanceId' => $content->public_id,
        ];
    }

    /**
     * Entries as the editor gets them, each `module` normalised (EditorModuleReference): one
     * still stored as a bare logical path is pinned to the version installed now, the version
     * it is about to be edited against, and the first save stores the pin.
     *
     * @param  list<array<string, mixed>>  $widgets
     * @return list<array<string, mixed>>
     */
    private static function pinned(array $widgets, EditorModuleReference $references): array
    {
        return array_map(function (array $entry) use ($references) {
            if (array_key_exists('module', $entry)) {
                $entry['module'] = $references->normalise($entry['module']);
            }

            return $entry;
        }, $widgets);
    }

    /** Conformance content is never edited, whatever the gate says (R13). */
    private static function editable(ContentInstance $content): void
    {
        if ($content->conformance) {
            abort(404);
        }
    }

    private static function malformed(): JsonResponse
    {
        return response()->json(['ok' => false, 'reason' => 'malformed'], 422);
    }
}
