<?php

namespace App\Http\Controllers\Grout;

use App\Grout\Authoring\AuthoringViewerInputs;
use App\Grout\Authoring\ContentCheckFailed;
use App\Grout\Authoring\ContentComposer;
use App\Grout\Authoring\PublishUnavailable;
use App\Grout\Authoring\WidgetName;
use App\Grout\Viewer\HostAsset;
use App\Http\Controllers\Controller;
use App\Models\ContentInstance;
use Closure;
use Illuminate\Contracts\View\View;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use JsonException;
use stdClass;
use WebNubs\Laravel\Delivery\Content\ModuleResolver;
use WebNubs\Laravel\Delivery\Models\LearnerState;
use WebNubs\Laravel\Delivery\Page\RuntimeImportMap;

/**
 * The composition pages (quick task 260928-g4h): the author's content list, and one content
 * instance's widget list, where widgets are added, reordered, duplicated, renamed, removed and
 * gathered into containers, then published. Every route here sits behind AuthoringEnabled (404
 * unless `grout.authoring.enabled` is strictly true) and is unauthenticated, as part 2's are.
 *
 * This class owns only the HTTP concerns: which content (conformance content is a 404 whatever
 * the gate says, R13), the body's size and exact shape, and the status. Every decision about
 * the content is ContentComposer's, one method per endpoint.
 *
 * Every verdict about the content is HTTP 200: `{ok: true, focus}` (publish and discard answer
 * `{ok: true}`, create `{ok: true, url}`) or `{ok: false, rule, message, problems}`. A 4xx is
 * only for a request that is not an operation at all (404 nothing to operate on, 413 too large,
 * 419 no CSRF token, 422 not the operation's exact shape). A check that cannot run answers 503
 * `{ok: false, reason: "unavailable"}` and writes nothing.
 */
class CompositionController extends Controller
{
    /** GET /author: the content list, with "New content". */
    public function index(HostAsset $assets): View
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
            'composeScript' => $assets->url('compose.js'),
            'composeIntegrity' => $assets->integrity('compose.js'),
            'data' => [
                'csrfToken' => csrf_token(),
                'urls' => ['create' => route('author.content.store')],
            ],
        ]);
    }

    /** POST /author/content {title} or {title, copyOf}: new content, answering its composition page. */
    public function store(Request $request, ContentComposer $composer): JsonResponse
    {
        $body = self::body($request, ['title'], ['title', 'copyOf']);
        if ($body instanceof JsonResponse) {
            return $body;
        }
        $copyOf = property_exists($body, 'copyOf') ? $body->copyOf : null;
        if (! is_string($body->title) || (property_exists($body, 'copyOf') && ! is_string($copyOf))) {
            return self::malformed();
        }

        try {
            $result = $composer->create($body->title, $copyOf);
        } catch (ContentCheckFailed $e) {
            report($e);

            return response()->json(['ok' => false, 'reason' => 'unavailable'], 503);
        }

        return $result['ok']
            ? response()->json(['ok' => true, 'url' => route('author.compose', $result['publicId'])])
            : self::verdict($result);
    }

    /** GET /author/content/{content}: the composition page. */
    public function show(ContentInstance $content, ContentComposer $composer, HostAsset $assets, RuntimeImportMap $importMap): View
    {
        self::composable($content);

        $widgets = $content->authoringWidgets();
        $resolver = app(ModuleResolver::class);
        $count = count($widgets);
        // How many learners have state stored under each widget id: read, never written (L6).
        $learners = LearnerState::query()
            ->where('content_id', $content->public_id)
            ->selectRaw('widget_id, count(distinct learner_key) as learners')
            ->groupBy('widget_id')
            ->pluck('learners', 'widget_id');

        // Where each child is placed: container widgetId and slot label, by child widgetId.
        $placements = [];
        foreach ($widgets as $entry) {
            foreach (self::slotsOf($entry) ?? [] as $slot) {
                if (is_string($slot->childWidgetId ?? null)) {
                    $placements[$slot->childWidgetId] ??= [
                        'container' => is_string($entry['widgetId'] ?? null) ? $entry['widgetId'] : '',
                        'slot' => is_string($slot->label ?? null) ? $slot->label : (is_string($slot->slotId ?? null) ? $slot->slotId : ''),
                    ];
                }
            }
        }

        $items = [];
        foreach ($widgets as $i => $entry) {
            $widgetId = is_string($entry['widgetId'] ?? null) ? $entry['widgetId'] : '';
            $slots = self::slotsOf($entry);
            $module = $resolver->resolve($entry['module'] ?? null);
            $items[] = [
                'widgetId' => $widgetId,
                'position' => $i + 1,
                'count' => $count,
                'modulePath' => $module?->path ?? (is_string($entry['module'] ?? null) ? $entry['module'] : ''),
                'moduleTitle' => $module === null ? 'a module that is not installed' : app(WidgetName::class)->of($module, app()->getLocale()),
                'learners' => (int) ($learners[$widgetId] ?? 0),
                'slotCount' => $slots === null ? null : count($slots),
                'containerUrl' => $slots === null || $widgetId === '' ? null : route('author.container', ['content' => $content, 'widget' => $widgetId]),
                'placement' => $placements[$widgetId] ?? null,
                'editUrl' => $module?->config_version !== null && $widgetId !== ''
                    ? route('author.widget.show', ['content' => $content, 'widget' => $widgetId])
                    : null,
            ];
        }

        return view('author.compose', [
            'content' => $content,
            'items' => $items,
            'importMap' => $importMap->forPage(),
            'modules' => $installable = $composer->installableModules(),
            // A module with no form schema has no editor here (FORM-001), so adding one would
            // leave an entry nobody can configure: it is named below the control instead.
            'leafModules' => array_values(array_filter($installable, fn (array $m) => ! $m['holdsSlots'] && $m['hasFormSchema'])),
            'unauthorableModules' => array_values(array_filter($installable, fn (array $m) => ! $m['holdsSlots'] && ! $m['hasFormSchema'])),
            'containerModules' => array_values(array_filter($installable, fn (array $m) => $m['holdsSlots'])),
            'aggregationPolicies' => ContentComposer::AGGREGATION_POLICIES,
            'unattemptedPolicies' => ContentComposer::UNATTEMPTED_POLICIES,
            'hasDraft' => $content->hasDraft(),
            'composeScript' => $assets->url('compose.js'),
            'composeIntegrity' => $assets->integrity('compose.js'),
            'data' => [
                'content' => ['contentInstanceId' => $content->public_id, 'title' => $content->title],
                'csrfToken' => csrf_token(),
                'locale' => app()->getLocale(),
                'urls' => [
                    'add' => route('author.compose.add', $content),
                    'publish' => route('author.compose.publish', $content),
                    'discard' => route('author.compose.discard', $content),
                    'move' => route('author.compose.move', $content),
                    'duplicate' => route('author.compose.duplicate', $content),
                    'rename' => route('author.compose.rename', $content),
                    'remove' => route('author.compose.remove', $content),
                ],
            ],
        ]);
    }

    /** POST /author/content/{content}/widgets {module, name}. */
    public function add(ContentInstance $content, Request $request, ContentComposer $composer): JsonResponse
    {
        self::composable($content);
        $body = self::body($request, ['module', 'name'], ['module', 'name', 'container']);
        if ($body instanceof JsonResponse) {
            return $body;
        }
        if (! is_string($body->module) || ! is_string($body->name)) {
            return self::malformed();
        }

        // `container`: an object of at most the two policy keys, each a string. A missing policy
        // is the composer's verdict (ENVELOPE-033/034), not a malformed request.
        $container = null;
        if (property_exists($body, 'container')) {
            if (! $body->container instanceof stdClass) {
                return self::malformed();
            }
            $container = get_object_vars($body->container);
            if (array_diff(array_keys($container), ['aggregationPolicy', 'unattemptedChildPolicy']) !== []
                || array_filter($container, fn (mixed $v) => ! is_string($v)) !== []) {
                return self::malformed();
            }
        }

        return self::run(fn () => $composer->add($content, $body->module, $body->name, $container));
    }

    /** POST /author/content/{content}/move {widgetId, direction: "up"|"down"}. */
    public function move(ContentInstance $content, Request $request, ContentComposer $composer): JsonResponse
    {
        self::composable($content);
        $body = self::body($request, ['widgetId', 'direction']);
        if ($body instanceof JsonResponse) {
            return $body;
        }
        if (! is_string($body->widgetId) || ! in_array($body->direction, ['up', 'down'], true)) {
            return self::malformed();
        }

        return self::run(fn () => $composer->move($content, $body->widgetId, $body->direction));
    }

    /** POST /author/content/{content}/duplicate {widgetId}. */
    public function duplicate(ContentInstance $content, Request $request, ContentComposer $composer): JsonResponse
    {
        return $this->onWidget($content, $request, fn (string $widgetId) => $composer->duplicate($content, $widgetId));
    }

    /** POST /author/content/{content}/rename {widgetId, newWidgetId}. */
    public function rename(ContentInstance $content, Request $request, ContentComposer $composer): JsonResponse
    {
        self::composable($content);
        $body = self::body($request, ['widgetId', 'newWidgetId']);
        if ($body instanceof JsonResponse) {
            return $body;
        }
        if (! is_string($body->widgetId) || ! is_string($body->newWidgetId)) {
            return self::malformed();
        }

        return self::run(fn () => $composer->rename($content, $body->widgetId, $body->newWidgetId));
    }

    /** POST /author/content/{content}/remove {widgetId}. */
    public function remove(ContentInstance $content, Request $request, ContentComposer $composer): JsonResponse
    {
        return $this->onWidget($content, $request, fn (string $widgetId) => $composer->remove($content, $widgetId));
    }

    /** POST /author/content/{content}/discard {}. */
    public function discard(ContentInstance $content, Request $request, ContentComposer $composer): JsonResponse
    {
        self::composable($content);
        $body = self::body($request, []);
        if ($body instanceof JsonResponse) {
            return $body;
        }

        return self::run(fn () => $composer->discard($content), withFocus: false);
    }

    /** GET /author/content/{content}/containers/{widget}: one container's editor (L5). */
    public function container(ContentInstance $content, string $widget, HostAsset $assets): View
    {
        self::composable($content);

        $widgets = $content->authoringWidgets();
        $entry = null;
        foreach ($widgets as $candidate) {
            if (($candidate['widgetId'] ?? null) === $widget) {
                $entry = $candidate;
                break;
            }
        }
        $slots = $entry === null ? null : self::slotsOf($entry);
        if ($slots === null) {
            abort(404);
        }

        // A child is any entry that is not a container, other than this one; one held by
        // another container is annotated, and choosing it is refused on save (ENVELOPE-040).
        $heldBy = [];
        foreach ($widgets as $other) {
            if (($other['widgetId'] ?? null) === $widget) {
                continue;
            }
            foreach (self::slotsOf($other) ?? [] as $slot) {
                if (is_string($slot->childWidgetId ?? null) && is_string($other['widgetId'] ?? null)) {
                    $heldBy[$slot->childWidgetId] ??= $other['widgetId'];
                }
            }
        }
        $children = [];
        foreach ($widgets as $candidate) {
            if (is_string($candidate['widgetId'] ?? null) && $candidate['widgetId'] !== $widget && ! array_key_exists('slots', $candidate)) {
                $children[] = ['widgetId' => $candidate['widgetId'], 'heldBy' => $heldBy[$candidate['widgetId']] ?? null];
            }
        }

        $string = fn (mixed $object, string $key) => $object instanceof stdClass && is_string($object->{$key} ?? null) ? $object->{$key} : '';
        $rows = array_map(fn (mixed $slot) => [
            'slotId' => $string($slot, 'slotId'),
            'childWidgetId' => $string($slot, 'childWidgetId'),
            'label' => $string($slot, 'label'),
            'at' => $slot instanceof stdClass && (is_int($slot->at ?? null) || is_float($slot->at ?? null)) ? self::clock($slot->at) : '',
        ], $slots);
        $gates = is_array($entry['gates'] ?? null) ? $entry['gates'] : [];
        // A timed module (MODULE-040) gets a time per slot and the answer-chain checkbox. The
        // checkbox is ticked only when the gates are exactly that chain; any other gates are
        // "custom", and the checkbox leaves them alone.
        $timed = app(ModuleResolver::class)->resolve($entry['module'] ?? null)?->slot_timing === 'timeline';
        $chained = $gates !== [] && ContentComposer::sameGates($gates, ContentComposer::answerChain($slots));

        return view('author.container', [
            'content' => $content,
            'widgetId' => $widget,
            'children' => $children,
            'slots' => $rows,
            'timed' => $timed,
            'requireAnswers' => $chained,
            'customGates' => $gates !== [] && ! $chained,
            'savedSlots' => array_values(array_filter($rows, fn (array $row) => $row['slotId'] !== '')),
            'aggregationPolicy' => is_string($entry['aggregationPolicy'] ?? null) ? $entry['aggregationPolicy'] : '',
            'unattemptedChildPolicy' => is_string($entry['unattemptedChildPolicy'] ?? null) ? $entry['unattemptedChildPolicy'] : '',
            'aggregationPolicies' => ContentComposer::AGGREGATION_POLICIES,
            'unattemptedPolicies' => ContentComposer::UNATTEMPTED_POLICIES,
            'aspects' => ContentComposer::ASPECTS,
            'gates' => array_map(fn (mixed $gate) => [
                'slotId' => $string($gate, 'slotId'),
                'observedSlotId' => $string($gate, 'observedSlotId'),
                'aspect' => $string($gate, 'aspect'),
                'equals' => $gate instanceof stdClass && ($gate->equals ?? null) === false ? 'false' : 'true',
            ], $gates),
            'composeScript' => $assets->url('compose.js'),
            'composeIntegrity' => $assets->integrity('compose.js'),
            'data' => [
                'content' => ['contentInstanceId' => $content->public_id, 'title' => $content->title],
                'container' => ['widgetId' => $widget],
                'csrfToken' => csrf_token(),
                'urls' => ['container' => route('author.compose.container', $content)],
            ],
        ]);
    }

    /**
     * PUT /author/content/{content}/container {widgetId, slots, aggregationPolicy,
     * unattemptedChildPolicy, gates[, requireAnswers]}. `requireAnswers`, when sent, is a boolean:
     * true replaces the gates with the answer chain, false clears that chain (MODULE-040's timed
     * containers; the composer documents both).
     */
    public function updateContainer(ContentInstance $content, Request $request, ContentComposer $composer): JsonResponse
    {
        self::composable($content);
        $keys = ['widgetId', 'slots', 'aggregationPolicy', 'unattemptedChildPolicy', 'gates'];
        $body = self::body($request, $keys, [...$keys, 'requireAnswers']);
        if ($body instanceof JsonResponse) {
            return $body;
        }
        $requireAnswers = $body->requireAnswers ?? null;
        if (! is_string($body->widgetId) || ($requireAnswers !== null && ! is_bool($requireAnswers))) {
            return self::malformed();
        }

        // Type faults inside slots, policies and gates are verdicts (the composer's), not 422s.
        return self::run(fn () => $composer->editContainer(
            $content, $body->widgetId, $body->slots, $body->aggregationPolicy, $body->unattemptedChildPolicy, $body->gates, $requireAnswers,
        ));
    }

    /** POST /author/content/{content}/publish {}. */
    public function publish(ContentInstance $content, Request $request, ContentComposer $composer, AuthoringViewerInputs $viewer): JsonResponse
    {
        self::composable($content);
        // `{}` publishes. `{"dryRun": true}` runs every check a publish runs and writes nothing:
        // the page asks it first, then asks each widget its own check (LIFECYCLE-031) in the
        // browser, so the author meets the server's refusals before the widgets' ones, in the
        // author page's order.
        // A dry run answers the CURRENT draft's check data and its revision, and the publish that
        // follows names that revision: the page publishes exactly what it asked the widgets about.
        $body = self::body($request, [], ['dryRun'], ['revision']);
        if ($body instanceof JsonResponse) {
            return $body;
        }
        if (property_exists($body, 'dryRun') && $body->dryRun !== true) {
            return self::malformed();
        }
        if (property_exists($body, 'revision') && ! is_string($body->revision)) {
            return self::malformed();
        }
        if (! property_exists($body, 'dryRun')) {
            return self::run(fn () => $composer->publish($content, revision: $body->revision ?? null), withFocus: false);
        }

        $checked = self::run(fn () => $composer->publish($content, dryRun: true), withFocus: false);
        if ($checked->getData()->ok !== true) {
            return $checked;
        }
        $revision = $composer->draftRevision($content);
        $fresh = $content->fresh();

        return response()->json(['ok' => true, 'check' => $this->checkData($fresh, $viewer), 'revision' => $revision]);
    }

    /**
     * What the page asks each widget about (LIFECYCLE-031): the authoring copy's entries as the
     * viewer resolves them, and each one's editor link when its module has a form schema.
     *
     * @return array<string, mixed>
     */
    private function checkData(ContentInstance $content, AuthoringViewerInputs $viewer): array
    {
        $check = $viewer->draftFor($content);
        $resolver = app(ModuleResolver::class);
        $editUrls = [];
        foreach ($content->authoringWidgets() as $entry) {
            $widgetId = is_string($entry['widgetId'] ?? null) ? $entry['widgetId'] : '';
            $module = $resolver->resolve($entry['module'] ?? null);
            $editUrls[$widgetId] = $module?->config_version !== null && $widgetId !== ''
                ? route('author.widget.show', ['content' => $content, 'widget' => $widgetId])
                : null;
        }
        $check['editUrls'] = (object) $editUrls;

        return $check;
    }

    // ---------------------------------------------------------------------------------------

    /**
     * Seconds as an author writes them: m:ss, or h:mm:ss from an hour, with any fraction kept to
     * the millisecond (1:30.25), so saving the form again does not move the slot.
     */
    private static function clock(int|float $seconds): string
    {
        $seconds = max(0, $seconds);
        $whole = (int) floor($seconds);
        $ms = (int) round(($seconds - $whole) * 1000);
        if ($ms === 1000) {
            $whole++;
            $ms = 0;
        }
        $h = intdiv($whole, 3600);
        $m = intdiv($whole % 3600, 60);
        $s = str_pad((string) ($whole % 60), 2, '0', STR_PAD_LEFT).($ms > 0 ? '.'.rtrim(sprintf('%03d', $ms), '0') : '');

        return $h > 0 ? sprintf('%d:%02d:%s', $h, $m, $s) : "{$m}:{$s}";
    }

    /**
     * An entry's `slots` when it is a container (a list there), else null.
     *
     * @param  array<string, mixed>  $entry
     * @return list<mixed>|null
     */
    private static function slotsOf(array $entry): ?array
    {
        return is_array($entry['slots'] ?? null) && array_is_list($entry['slots']) ? $entry['slots'] : null;
    }

    /** An operation whose body is exactly `{widgetId}`. */
    private function onWidget(ContentInstance $content, Request $request, Closure $operation): JsonResponse
    {
        self::composable($content);
        $body = self::body($request, ['widgetId']);
        if ($body instanceof JsonResponse) {
            return $body;
        }
        if (! is_string($body->widgetId)) {
            return self::malformed();
        }

        return self::run(fn () => $operation($body->widgetId));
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
