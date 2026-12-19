<?php

namespace App\Http\Controllers\Grout;

use App\Grout\Authoring\ContentCheckFailed;
use App\Grout\Authoring\ContentComposer;
use App\Grout\Authoring\PublishUnavailable;
use App\Grout\Viewer\HostAsset;
use App\Http\Controllers\Controller;
use App\Models\ContentInstance;
use Closure;
use Illuminate\Contracts\View\View;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use JsonException;
use stdClass;

/**
 * The author's content list and the content-level operations around the author page's editor:
 * create (with a root widget, or as a copy), publish and discard. Every route here sits behind
 * AuthoringEnabled (404 unless `grout.authoring.enabled` is strictly true) and is
 * unauthenticated. Building the content is the editor's, saved whole by AuthorController.
 *
 * This class owns only the HTTP concerns: which content (conformance content is a 404 whatever
 * the gate says, R13), the body's size and exact shape, and the status. Every decision about
 * the content is ContentComposer's.
 *
 * Every verdict about the content is HTTP 200: `{ok: true}` (create `{ok: true, url}`) or
 * `{ok: false, rule, message, problems}`. A 4xx is only for a request that is not an operation
 * at all (404 nothing to operate on, 413 too large, 419 no CSRF token, 422 not the operation's
 * exact shape). A check that cannot run answers 503 `{ok: false, reason: "unavailable"}` and
 * writes nothing.
 */
class CompositionController extends Controller
{
    /** GET /author: the content list, with "New content". */
    public function index(HostAsset $assets, ContentComposer $composer): View
    {
        $contents = ContentInstance::query()->where('conformance', false)->orderBy('title')->orderBy('public_id')->get();

        return view('author.index', [
            'contents' => $contents->map(fn (ContentInstance $content) => [
                'publicId' => $content->public_id,
                'title' => $content->title,
                'url' => route('author.compose', $content),
                'published' => count($content->widgets),
                'pending' => $content->hasDraft(),
            ])->all(),
            // The widget a new content starts from: any installed widget with a form schema.
            'rootModules' => array_values(array_filter($composer->installableModules(), fn (array $m) => $m['hasFormSchema'])),
            'indexScript' => $assets->url('author-index.js'),
            'indexIntegrity' => $assets->integrity('author-index.js'),
            'data' => [
                'csrfToken' => csrf_token(),
                'urls' => ['create' => route('author.content.store')],
            ],
        ]);
    }

    /**
     * POST /author/content {title, module} or {title, copyOf}: new content whose draft is one
     * root widget of the installed module (the editor builds the rest), or a copy of another
     * content's authoring copy. Answers the new content's author page.
     */
    public function store(Request $request, ContentComposer $composer): JsonResponse
    {
        $body = self::body($request, ['title', 'module'], ['title', 'copyOf']);
        if ($body instanceof JsonResponse) {
            return $body;
        }
        $copyOf = property_exists($body, 'copyOf') ? $body->copyOf : null;
        $module = property_exists($body, 'module') ? $body->module : null;
        if (! is_string($body->title) || ($copyOf !== null && ! is_string($copyOf)) || ($module !== null && ! is_string($module))) {
            return self::malformed();
        }

        try {
            $result = $composer->create($body->title, $copyOf, $module);
        } catch (ContentCheckFailed $e) {
            report($e);

            return response()->json(['ok' => false, 'reason' => 'unavailable'], 503);
        }

        return $result['ok']
            ? response()->json(['ok' => true, 'url' => route('author.compose', $result['publicId'])])
            : self::verdict($result);
    }

    public function discard(ContentInstance $content, Request $request, ContentComposer $composer): JsonResponse
    {
        self::composable($content);
        $body = self::body($request, []);
        if ($body instanceof JsonResponse) {
            return $body;
        }

        return self::run(fn () => $composer->discard($content), withFocus: false);
    }

    /**
     * POST /author/content/{content}/publish {}: the draft becomes what learners see, after
     * every check a save runs and MIGRATE-044 (nothing needs attention). No draft is a no-op.
     */
    public function publish(ContentInstance $content, Request $request, ContentComposer $composer): JsonResponse
    {
        self::composable($content);
        $body = self::body($request, []);
        if ($body instanceof JsonResponse) {
            return $body;
        }

        return self::run(fn () => $composer->publish($content), withFocus: false);
    }

    /** Conformance content is never composed, whatever the gate says (R13). */
    private static function composable(ContentInstance $content): void
    {
        if ($content->conformance) {
            abort(404);
        }
    }

    /**
     * The raw body, decoded in OBJECT mode (so `{}` stays `{}`), when it is under the size cap,
     * within the depth cap, and an object with exactly one of $shapes' key sets.
     *
     * @param  list<string>  ...$shapes
     */
    private static function body(Request $request, array ...$shapes): stdClass|JsonResponse
    {
        $raw = $request->getContent();
        if (strlen($raw) > AuthorController::MAX_BODY_BYTES) {
            return response()->json(['ok' => false, 'reason' => 'too-large'], 413);
        }

        try {
            $body = json_decode($raw, false, AuthorController::MAX_DEPTH, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            return self::malformed();
        }
        if (! $body instanceof stdClass) {
            return self::malformed();
        }

        $have = array_keys(get_object_vars($body));
        sort($have);
        foreach ($shapes as $shape) {
            sort($shape);
            if ($have === $shape) {
                return $body;
            }
        }

        return self::malformed();
    }

    /** Run an operation; a check that cannot run answers 503 and wrote nothing. */
    private static function run(Closure $operation, bool $withFocus = true): JsonResponse
    {
        try {
            $result = $operation();
        } catch (ContentCheckFailed|PublishUnavailable $e) {
            report($e);

            return response()->json(['ok' => false, 'reason' => 'unavailable'], 503);
        }

        if (! $result['ok']) {
            return self::verdict($result);
        }

        return response()->json($withFocus ? ['ok' => true, 'focus' => $result['focus']] : ['ok' => true]);
    }

    private static function verdict(array $result): JsonResponse
    {
        return response()->json([
            'ok' => false,
            'rule' => $result['rule'],
            'message' => $result['message'],
            'problems' => $result['problems'],
        ]);
    }

    private static function malformed(): JsonResponse
    {
        return response()->json(['ok' => false, 'reason' => 'malformed'], 422);
    }
}
