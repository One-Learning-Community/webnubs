<?php

namespace App\Http\Controllers\Grout;

use App\Grout\Authoring\ContentComposer;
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
use JsonException;
use stdClass;
use WebNubs\Laravel\Authoring\CheckUnavailable;
use WebNubs\Laravel\Authoring\EditorData;
use WebNubs\Laravel\Delivery\Page\SubresourceIntegrity;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * The author page: one @webnubs/editor on a whole content instance, children and grandchildren
 * included (nested containers, part 2). Every route here sits behind AuthoringEnabled (D-10).
 *
 * `show` serves the page: the import map the preview runs on, the studio build's one module script
 * under its digest directory, and an inert JSON data block. Most of that block is the package's
 * EditorData: the authoring copy, the widget types an author may add, the widgets the editor loads,
 * and the preview's viewer inputs. The rest is this host's: where the page saves, publishes and
 * discards, and what "Choose an asset" offers.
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

    public function show(ContentInstance $content, EditorData $editor, SubresourceIntegrity $integrity): View|Response
    {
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

        // The conformance probe is test equipment, never a widget an author adds or previews.
        $probe = InstalledModule::where('path', ConformanceContentSeeder::MODULE)->pluck('name')->all();
        $metadata = $content->authoringMetadata();
        $document = (object) [
            'widgets' => array_map(fn (array $entry) => (object) $entry, $content->authoringWidgets()),
            ...($metadata === null ? [] : ['metadata' => $metadata]),
        ];

        return view('author.show', [
            'content' => $content,
            'hasDraft' => $content->hasDraft(),
            'studioScript' => asset("{$studioBase}/studio.js"),
            'studioStyle' => asset("{$studioBase}/studio.css"),
            // INTEGRITY-004, as the import map does: null (no attribute) if the build lacks the file.
            'studioIntegrity' => $integrity->forFile($studio->fileOf($build, 'studio.js')),
            'studioStyleIntegrity' => $integrity->forFile($studio->fileOf($build, 'studio.css')),
            'data' => [
                'title' => $content->title,
                // content, widgetTypes, widgets, preview, locale: what the editor is given.
                ...$editor->for($document, id: $content->public_id, except: $probe),
                'save' => ['url' => route('author.content.save', $content), 'csrfToken' => csrf_token()],
                'publish' => ['url' => route('author.compose.publish', $content)],
                // Discard goes back to the published copy; content never published has none, and
                // discarding its draft would throw away all there is of it.
                'discard' => $content->widgets === [] ? null : ['url' => route('author.compose.discard', $content)],
                'hasDraft' => $content->hasDraft(),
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
        } catch (CheckUnavailable $e) {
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
