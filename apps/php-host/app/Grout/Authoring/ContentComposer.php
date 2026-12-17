<?php

namespace App\Grout\Authoring;

use App\Models\ContentInstance;
use Closure;
use Database\Seeders\ConformanceContentSeeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use stdClass;
use Throwable;
use WebNubs\Laravel\Delivery\Content\ModuleReferences;
use WebNubs\Laravel\Delivery\Content\ModuleResolver;
use WebNubs\Laravel\Delivery\Models\LearnerState;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Registry\Models\InstalledModule;
use WebNubs\Laravel\Validation\Envelope\SlotTimingCheck;

/**
 * Every structural operation on a content instance's widget list (quick task 260928-g4h, L1):
 * create content, add a widget, publish and, beside them, the list and container operations.
 * The composition page's controller owns only the HTTP concerns and calls one method here per
 * endpoint.
 *
 * ── THE WORKING COPY (R2) ──
 *
 * Every composition write lands in `draft_widgets`, the content's working copy, created from
 * `widgets` on first use. Learners keep seeing `widgets` until publish() checks the draft and
 * copies it over in one transaction. That separation is what lets an entry that needs
 * attention be SAVED (every sample leaf starts out needing attention, R1) while content
 * carrying one is never PUBLISHED (MIGRATE-044), and nothing gates opening or rendering on
 * needs-attention (MIGRATE-045). This class and ContentInstance are the only code under app/
 * that names the column.
 *
 * ── EVERY WRITE IS VALIDATED WHOLE, AND REFUSED WHOLE ──
 *
 * commit() re-reads the row inside one transaction (SQLite takes its write lock at BEGIN, so
 * the last write wins and nothing interleaves between the check and the write, R14), applies
 * the operation to the fresh authoring copy, and checks the WHOLE result: first the host's own
 * rules (key sets, ids, installed modules, and in Task 3 the slot, label and policy rules), then
 * StructureCheck, which runs content-validate's `validateEnvelopeStructure` and the viewer's
 * `checkGates` in node. Any problem refuses the operation with nothing written and names the
 * rule. A check that cannot run throws ContentCheckFailed and writes nothing.
 *
 * Every method answers `['ok' => true, 'focus' => ?string]` or
 * `['ok' => false, 'rule' => string, 'message' => string, 'problems' => list<problem>]`, where a
 * problem is `{rule, pointer, message, widgetId?, editUrl?}` and `rule` and `message` are the
 * first problem's. No method reads or writes a learner state, event or incident row, apart from
 * reading which widget ids hold stored state, so a new id never adopts another widget's state.
 *
 * Not final, so a test can bind a double.
 */
class ContentComposer
{
    /** Every key a widget entry may carry (§§4, 11, 12). Anything else is ENVELOPE-028. */
    public const ENTRY_KEYS = ['widgetId', 'module', 'config', 'configVersion', 'slots', 'aggregationPolicy', 'unattemptedChildPolicy', 'gates', 'tokens'];

    /** A slot member's keys, exactly (ENVELOPE-031, ENVELOPE-032). */
    private const SLOT_KEYS = ['slotId', 'childWidgetId', 'label', 'at'];

    /**
     * The aggregation policies an author may choose (R8): CONTAINER-008's closed set less
     * `weighted`, which nothing authors a weight for (09-container.md §12) and which the
     * reference viewer refuses at declaration, replacing the container's whole layout.
     */
    public const AGGREGATION_POLICIES = ['mean', 'all-or-nothing', 'best-of'];

    /** ENVELOPE-034's closed set. */
    public const UNATTEMPTED_POLICIES = ['exclude-from-denominator', 'count-as-zero'];

    /** CONTAINER-028's closed set of observable aspects, the viewer's OBSERVABLE_ASPECTS (R4). */
    public const ASPECTS = ['attempted', 'responded', 'complete'];

    /** The keys that are container structure, and mean nothing on an entry without `slots`. */
    private const CONTAINER_KEYS = ['aggregationPolicy', 'unattemptedChildPolicy', 'gates'];

    /** Keys that name a position, which ENVELOPE-027 forbids anywhere. */
    private const POSITION_KEYS = ['order', 'index', 'position'];

    /** The longest title, and the longest widget name, accepted. */
    public const MAX_TITLE = 200;

    /** C0 and C1 controls, and the two Unicode line and paragraph separators. */
    private const CONTROL = '/[\x{0000}-\x{001F}\x{007F}-\x{009F}\x{2028}\x{2029}]/u';

    public function __construct(
        private readonly StructureCheck $structure,
        private readonly ContentCheck $check,
        private readonly AuthoringFiles $files,
        private readonly WidgetIds $ids,
    ) {}

    /**
     * The modules an author may add: every installed module except the conformance probe
     * (R13), by title.
     *
     * @return list<array{path: string, title: string, hasFormSchema: bool, holdsSlots: bool}>
     */
    public function installableModules(): array
    {
        $names = app(WidgetName::class);
        $locale = app()->getLocale();

        return InstalledModule::current()
            ->where('path', '!=', ConformanceContentSeeder::MODULE)
            ->orderBy('path')
            ->get()
            ->map(fn (InstalledModule $module) => [
                'path' => $module->path,
                // FORM-043: the widget's own name, else its installed title.
                'title' => $names->of($module, $locale),
                'hasFormSchema' => $module->config_version !== null,
                'holdsSlots' => $this->slotBearing($module),
            ])
            ->sort(fn (array $a, array $b) => strcasecmp($a['title'], $b['title']) ?: strcmp($a['path'], $b['path']))
            ->values()
            ->all();
    }

    /**
     * Whether a module can be added as a container (R7). Nothing machine-readable says a module
     * is a container: container-ness is a fact of the ENTRY (ENVELOPE-031, `slots` present). The
     * only module-level signal is the element manifest: a custom-element declaration carrying a
     * non-empty `slots` list (the reference container declares `«slotId»`), and no leaf's does.
     *
     * The manifest is read through AuthoringFiles::verifiedBytes, on this authoring path only,
     * never on the render path. No manifest means "not a container module"; a read or
     * verification failure means the same, and is reported.
     */
    public function slotBearing(InstalledModule $module): bool
    {
        $file = $this->files->file($module, FileRole::ElementManifest);
        if ($file === null) {
            return false;
        }

        try {
            $manifest = json_decode($this->files->verifiedBytes($file), false, 128, JSON_THROW_ON_ERROR);
        } catch (Throwable $e) {
            report($e);

            return false;
        }

        foreach (is_array($manifest->modules ?? null) ? $manifest->modules : [] as $entry) {
            foreach (is_object($entry) && is_array($entry->declarations ?? null) ? $entry->declarations : [] as $declaration) {
                if (is_object($declaration) && ($declaration->customElement ?? null) === true
                    && is_array($declaration->slots ?? null) && $declaration->slots !== []) {
                    return true;
                }
            }
        }

        return false;
    }

    // Operations ----------------------------------------------------------------------------

    /**
     * New content with a fresh contentInstanceId (ENVELOPE-006, ENVELOPE-010) and nothing
     * published. Its draft is `[]`, or, with $copyOf, the source's authoring copy (R15): widget
     * ids are kept, because learner state is keyed by the (content, widgetId) tuple
     * (ENVELOPE-011, ENVELOPE-012) and the same ids in a new instance collide with nothing. No
     * learner state is copied. A copy is checked whole before it is written, like every other
     * composition write.
     *
     * @return array{ok: true, publicId: string}|array{ok: false, rule: string, message: string, problems: list<array<string, mixed>>}
     *
     * @throws ContentCheckFailed
     */
    public function create(string $title, ?string $copyOf = null): array
    {
        if (($problem = self::titleProblem($title)) !== null) {
            return self::refused([$problem]);
        }

        return DB::transaction(function () use ($title, $copyOf) {
            $draft = [];
            if ($copyOf !== null) {
                // Conformance content is never a source, whatever the gate says (R13).
                $source = ContentInstance::query()->where('public_id', $copyOf)->where('conformance', false)->first();
                if ($source === null) {
                    return self::refused([self::problem('host:no-such-content', '/copyOf', "There is no content \"{$copyOf}\" to copy. Nothing was created.")]);
                }
                $draft = $source->authoringWidgets();
                $problems = $this->problems($draft);
                if ($problems !== []) {
                    return self::refused($problems);
                }
            }

            $publicId = $this->freshPublicId($title);
            ContentInstance::create([
                'public_id' => $publicId,
                'title' => $title,
                'schema_version' => 1,
                'conformance' => false,
                'widgets' => [],
                'draft_widgets' => $draft,
            ]);

            return ['ok' => true, 'publicId' => $publicId];
        });
    }

    /**
     * Append a new entry from an installed module (R1, R13): a fresh legible widgetId, config
     * `{}` and configVersion the installed form schema's, or 1 (ENVELOPE-029's floor) for a
     * module installed without one.
     *
     * With $container (a slot-bearing module only, R7), the entry is a container with no
     * children yet: `slots: []` and the two policies AS AUTHORED. ENVELOPE-033/034 require an
     * authored choice and never a default, so a policy left out is refused, not filled in. A
     * slot-bearing module is added only as a container.
     *
     * @param  array{aggregationPolicy?: string, unattemptedChildPolicy?: string}|null  $container
     *
     * @throws ContentCheckFailed
     */
    public function add(ContentInstance $content, string $module, string $name, ?array $container = null): array
    {
        if (($refusal = $this->moduleProblem($module)) !== null) {
            return self::refused([$refusal]);
        }
        if (mb_strlen($name) > self::MAX_TITLE) {
            return self::refused([self::problem('host:name', '', 'A widget name is at most '.self::MAX_TITLE.' characters. Nothing was added.')]);
        }
        $installed = InstalledModule::current()->where('path', $module)->sole();

        $holdsSlots = $this->slotBearing($installed);
        if ($container !== null && ! $holdsSlots) {
            return self::refused([self::problem('host:not-a-container-module', '',
                "\"{$module}\" declares no slots in its element manifest, so it cannot hold other widgets. Add it as a widget instead. Nothing was added.")]);
        }
        if ($container === null && $holdsSlots) {
            return self::refused([self::problem('host:container-needs-policies', '',
                "\"{$module}\" holds other widgets. Add it as a container, choosing its aggregation policy and its unattempted-child policy (ENVELOPE-033, ENVELOPE-034). Nothing was added.")]);
        }

        return $this->commit($content, function (ContentInstance $fresh, array $widgets) use ($installed, $name, $container) {
            $taken = $this->takenIds($fresh);
            $widgetId = $this->ids->fresh(
                trim($name) !== '' ? $name : self::moduleName($installed),
                'widget',
                fn (string $id) => isset($taken[$id]),
            );

            $entry = [
                'widgetId' => $widgetId,
                // The spec's {url, integrity}: the hash names the module, so moving or updating it later
                // cannot change what this entry renders.
                'module' => app(ModuleReferences::class)->for($installed),
                'config' => new stdClass,
                'configVersion' => $installed->config_version ?? 1,
            ];
            if ($container !== null) {
                $entry['slots'] = [];
                foreach (['aggregationPolicy', 'unattemptedChildPolicy'] as $key) {
                    if (array_key_exists($key, $container)) {
                        $entry[$key] = $container[$key];
                    }
                }
            }
            $widgets[] = $entry;

            return self::changed($widgets, $widgetId);
        });
    }

    /**
     * Swap an entry with its neighbour (L11: order is array order and nothing else). A move
     * past either end is refused; the page never offers one.
     *
     * @throws ContentCheckFailed
     */
    public function move(ContentInstance $content, string $widgetId, string $direction): array
    {
        return $this->commit($content, function (ContentInstance $fresh, array $widgets) use ($widgetId, $direction) {
            $i = self::indexOf($widgets, $widgetId) ?? abort(404);
            $j = $direction === 'up' ? $i - 1 : $i + 1;
            if ($j < 0 || $j >= count($widgets)) {
                return self::refused([self::problem('host:order-boundary', "/widgets/{$i}",
                    "\"{$widgetId}\" is already ".($direction === 'up' ? 'first' : 'last').'. Nothing was moved.', $widgetId)]);
            }
            [$widgets[$i], $widgets[$j]] = [$widgets[$j], $widgets[$i]];

            return self::changed($widgets, $widgetId);
        });
    }

    /**
     * Insert a copy immediately after its source, with a fresh widgetId (ENVELOPE-009): the
     * source id less a trailing four-character suffix, then a new one. Every value is deep
     * copied through JSON in object mode, so `{}` stays `{}` and the copy shares nothing with
     * its source (L11). A container copies with `slots: []`, both policies and no `gates`,
     * because a child appears in exactly one place (R9).
     *
     * @throws ContentCheckFailed
     */
    public function duplicate(ContentInstance $content, string $widgetId): array
    {
        return $this->commit($content, function (ContentInstance $fresh, array $widgets) use ($widgetId) {
            $i = self::indexOf($widgets, $widgetId) ?? abort(404);
            $taken = $this->takenIds($fresh);
            $copyId = $this->ids->fresh(
                (string) preg_replace('/-[a-z0-9]{4}\z/', '', $widgetId),
                'widget',
                fn (string $id) => isset($taken[$id]),
            );

            $copy = [];
            foreach ($widgets[$i] as $key => $value) {
                $copy[$key] = match ($key) {
                    'widgetId' => $copyId,
                    'slots' => [],
                    default => self::deepCopy($value),
                };
            }
            unset($copy['gates']);

            array_splice($widgets, $i + 1, 0, [$copy]);

            return self::changed($widgets, $copyId);
        });
    }

    /**
     * Give an entry an author-chosen id (L2, R10), rewriting every slot `childWidgetId` that
     * names the old one in the same write. Refused when the id fails WidgetIds::problem, is
     * already an entry's (ENVELOPE-007), or is retired: published but removed in the draft, or
     * holding stored learner state here with no current entry (ENVELOPE-011). The host cannot
     * tell an undo from reuse, and silently adopting another widget's state corrupts it where a
     * refused undo does not. The widget's own stored state is not moved: a rename orphans it,
     * which the page says before the author renames.
     *
     * @throws ContentCheckFailed
     */
    public function rename(ContentInstance $content, string $widgetId, string $newWidgetId): array
    {
        return $this->commit($content, function (ContentInstance $fresh, array $widgets) use ($widgetId, $newWidgetId) {
            $i = self::indexOf($widgets, $widgetId) ?? abort(404);
            if ($newWidgetId === $widgetId) {
                return self::changed($widgets, $widgetId);
            }

            if (($policy = WidgetIds::problem($newWidgetId)) !== null) {
                return self::refused([self::problem($policy['rule'], "/widgets/{$i}/widgetId", $policy['message'], $widgetId)]);
            }
            if (self::indexOf($widgets, $newWidgetId) !== null) {
                return self::refused([self::problem('ENVELOPE-007', "/widgets/{$i}/widgetId",
                    "\"{$newWidgetId}\" is already another widget's id in this content, and a widgetId is unique within its envelope (ENVELOPE-007). Nothing was renamed.", $widgetId)]);
            }
            if (isset($this->takenIds($fresh)[$newWidgetId])) {
                return self::refused([self::problem('host:id-retired', "/widgets/{$i}/widgetId",
                    "\"{$newWidgetId}\" belonged to a widget that is no longer in this content, and learner state may be stored under it. "
                    .'State is keyed by the widgetId (ENVELOPE-011), so reusing it would hand that state to a different widget. Choose another id. Nothing was renamed.', $widgetId)]);
            }

            $widgets[$i]['widgetId'] = $newWidgetId;
            foreach ($widgets as $n => $entry) {
                if (! is_array($entry['slots'] ?? null)) {
                    continue;
                }
                $widgets[$n]['slots'] = array_map(function (mixed $slot) use ($widgetId, $newWidgetId) {
                    if ($slot instanceof stdClass && ($slot->childWidgetId ?? null) === $widgetId) {
                        $slot = clone $slot;
                        $slot->childWidgetId = $newWidgetId;
                    }

                    return $slot;
                }, $entry['slots']);
            }

            return self::changed($widgets, $newWidgetId);
        });
    }

    /**
     * Remove an entry (R6). Refused while a container slot holds it, naming the container and
     * the slot: "remove it from the slot too" would silently change a second entry and drop any
     * gate naming that slot. A container that still holds children is refused too, because
     * removing it would re-place them at top level. Discard is the undo. The removed widget's
     * stored learner state stays; the operator page lists it (L6).
     *
     * @throws ContentCheckFailed
     */
    public function remove(ContentInstance $content, string $widgetId): array
    {
        return $this->commit($content, function (ContentInstance $fresh, array $widgets) use ($widgetId) {
            $i = self::indexOf($widgets, $widgetId) ?? abort(404);

            foreach ($widgets as $entry) {
                foreach (is_array($entry['slots'] ?? null) ? $entry['slots'] : [] as $slot) {
                    if ($slot instanceof stdClass && ($slot->childWidgetId ?? null) === $widgetId) {
                        $container = (string) ($entry['widgetId'] ?? '');
                        $label = is_string($slot->label ?? null) ? $slot->label : (string) ($slot->slotId ?? '');

                        return self::refused([self::problem('host:slotted-child', "/widgets/{$i}",
                            "\"{$widgetId}\" is placed in container \"{$container}\", slot \"{$label}\". Take it out of that slot in the container's editor first. Nothing was removed.", $widgetId)]);
                    }
                }
            }

            $slots = $widgets[$i]['slots'] ?? null;
            if (is_array($slots) && $slots !== []) {
                return self::refused([self::problem('host:container-not-empty', "/widgets/{$i}/slots",
                    "The container \"{$widgetId}\" still holds ".count($slots).' slot(s). Remove its slots in the container\'s editor first, so no child is silently moved. Nothing was removed.', $widgetId)]);
            }

            array_splice($widgets, $i, 1);

            return self::changed($widgets, null);
        });
    }

    /**
     * Replace a container's slots, both policies and gates (L5). A slot without a `slotId` is
     * a new one, and gets an id minted from its label; an existing slotId is kept, so a slot's
     * identity survives reordering and relabelling. `gates` is stored as given, so `[]` stays
     * `[]`. Every value is checked by the whole-list rules and the viewer's own checkGates, and
     * a type fault is a verdict, never a 422.
     *
     * @throws ContentCheckFailed
     */
    public function editContainer(ContentInstance $content, string $widgetId, mixed $slots, mixed $aggregationPolicy, mixed $unattemptedChildPolicy, mixed $gates, ?bool $requireAnswers = null): array
    {
        return $this->commit($content, function (ContentInstance $fresh, array $widgets) use ($widgetId, $slots, $aggregationPolicy, $unattemptedChildPolicy, $gates, $requireAnswers) {
            $i = self::indexOf($widgets, $widgetId) ?? abort(404);
            if (! array_key_exists('slots', $widgets[$i])) {
                return self::refused([self::problem('host:not-a-container', "/widgets/{$i}",
                    "\"{$widgetId}\" is not a container: its entry carries no slots. Nothing was saved.", $widgetId)]);
            }

            if (is_array($slots) && array_is_list($slots)) {
                $taken = [];
                foreach ($slots as $slot) {
                    if ($slot instanceof stdClass && is_string($slot->slotId ?? null)) {
                        $taken[$slot->slotId] = true;
                    }
                }
                $slots = array_map(function (mixed $slot) use (&$taken) {
                    if (! $slot instanceof stdClass || property_exists($slot, 'slotId')) {
                        return $slot;
                    }
                    $slotId = $this->ids->fresh(is_string($slot->label ?? null) ? $slot->label : '', 'slot', fn (string $id) => isset($taken[$id]));
                    $taken[$slotId] = true;

                    return (object) (['slotId' => $slotId] + get_object_vars($slot));
                }, $slots);

                // A timed container's slots are kept in time order (ENVELOPE-045), so an author
                // never has to drag a row to match its time. A stable sort, and only when every
                // slot has a usable time: anything else is refused below with its own message.
                if (self::timed($widgets[$i]) && self::everySlotTimed($slots)) {
                    usort($slots, fn (stdClass $a, stdClass $b) => $a->at <=> $b->at);
                }

                if ($requireAnswers !== null) {
                    $chain = self::answerChain($slots);
                    // Unticking clears the chain the page showed, which is the saved order's
                    // when the same save also re-times the slots, as well as the new order's.
                    $stored = is_array($widgets[$i]['slots']) ? $widgets[$i]['slots'] : [];
                    if ($requireAnswers) {
                        $gates = $chain;
                    } elseif (self::sameGates($gates, $chain) || self::sameGates($gates, self::answerChain($stored))) {
                        $gates = [];
                    }
                }
            }

            $widgets[$i]['slots'] = $slots;
            $widgets[$i]['aggregationPolicy'] = $aggregationPolicy;
            $widgets[$i]['unattemptedChildPolicy'] = $unattemptedChildPolicy;
            $widgets[$i]['gates'] = $gates;

            return self::changed($widgets, $widgetId);
        });
    }

    /** Throw the draft away; the published copy is untouched. No draft is a no-op. */
    public function discard(ContentInstance $content): array
    {
        return DB::transaction(function () use ($content) {
            $fresh = ContentInstance::whereKey($content->getKey())->firstOrFail();
            if ($fresh->hasDraft()) {
                $fresh->discardDraft();
                $fresh->save();
            }

            return self::ok(null);
        });
    }

    /**
     * Copy the draft to `widgets`, after its gates: the whole-envelope rules, then per entry
     * MIGRATE-035 (its configVersion is the installed one), MIGRATE-044 (nothing needs
     * attention) and FORM-026 (the browser's validator accepts it), the last two re-run in node
     * against the form schema's bytes re-verified against the install record. Every problem
     * across every entry is reported. No draft is a no-op. MIGRATE-045 holds: nothing here gates
     * opening or rendering.
     *
     * @return array{ok: true, focus: null}|array{ok: false, rule: string, message: string, problems: list<array<string, mixed>>}
     *
     * @throws PublishUnavailable a gate could not run
     * @throws ContentCheckFailed the structure check could not run
     */
    public function publish(ContentInstance $content, bool $dryRun = false, ?string $revision = null): array
    {
        return DB::transaction(function () use ($content, $dryRun, $revision) {
            $fresh = ContentInstance::whereKey($content->getKey())->firstOrFail();
            if (! $fresh->hasDraft()) {
                return self::ok(null);
            }
            // The page asked the widgets about one revision of the draft (LIFECYCLE-031); a draft
            // that has moved since was never asked about, so it is not published.
            if ($revision !== null && ! hash_equals((string) self::revisionOf($fresh), $revision)) {
                return self::refused([self::problem('host:draft-changed', '',
                    'The content changed after its widgets were checked. Nothing was published. Publish again to check the current version.')]);
            }

            $widgets = $fresh->authoringWidgets();
            $problems = $this->problems($widgets);
            if ($problems === []) {
                $problems = $this->publishProblems($fresh, $widgets);
            }
            if ($problems !== []) {
                return self::refused($problems);
            }
            if ($dryRun) {
                return self::ok(null);
            }

            $fresh->publishDraft();
            $fresh->save();

            return self::ok(null);
        });
    }

    /**
     * The draft's revision: a digest of its stored bytes, or null with no draft. What a dry run
     * answers, and what a publish naming it is bound to.
     */
    public function draftRevision(ContentInstance $content): ?string
    {
        return self::revisionOf(ContentInstance::whereKey($content->getKey())->firstOrFail());
    }

    private static function revisionOf(ContentInstance $fresh): ?string
    {
        $bytes = $fresh->getRawOriginal('draft_widgets');

        return is_string($bytes) ? hash('sha256', $bytes) : null;
    }

    // The one write path --------------------------------------------------------------------

    /**
     * Apply $change to the fresh authoring copy, check the whole result, and write it to the
     * draft, all in one transaction. $change answers self::changed() or a refusal.
     *
     * @param  Closure(ContentInstance, list<array<string, mixed>>): array  $change
     *
     * @throws ContentCheckFailed
     */
    private function commit(ContentInstance $content, Closure $change): array
    {
        return DB::transaction(function () use ($content, $change) {
            $fresh = ContentInstance::whereKey($content->getKey())->firstOrFail();

            $outcome = $change($fresh, $fresh->authoringWidgets());
            if ($outcome['ok'] !== true) {
                return $outcome;
            }

            $problems = $this->problems($outcome['widgets']);
            if ($problems !== []) {
                return self::refused($problems);
            }

            $fresh->writeDraft($outcome['widgets']);
            $fresh->save();

            return self::ok($outcome['focus']);
        });
    }

    /**
     * Every problem with a whole widget list: the host's rules, then (only when those pass,
     * so node sees a well-formed list) the node structure check.
     *
     * @param  list<array<string, mixed>>  $widgets
     * @return list<array<string, mixed>>
     *
     * @throws ContentCheckFailed
     */
    private function problems(array $widgets): array
    {
        $problems = $this->hostProblems($widgets);
        if ($problems !== []) {
            return $problems;
        }

        return array_map(fn (array $fault) => self::problem(
            self::ruleFor($fault['code']),
            $fault['pointer'],
            $fault['code'] === 'container-claims-container'
                ? 'This host, like the reference viewer, renders one level of containers: a container cannot hold a container (D-17). '.$fault['message']
                : $fault['message'],
            self::widgetIdAt($widgets, $fault['pointer']),
        ), $this->structure->check($widgets));
    }

    /**
     * The host's own rules for a whole list (L9, L11): what content-validate's cross-entry
     * pass leaves to the schema, checked here because this host runs no schema over stored
     * content (F-56).
     *
     * @param  list<array<string, mixed>>  $widgets
     * @return list<array<string, mixed>>
     */
    private function hostProblems(array $widgets): array
    {
        $resolver = app(ModuleResolver::class);
        $problems = [];

        foreach ($widgets as $i => $entry) {
            $at = "/widgets/{$i}";
            $widgetId = is_string($entry['widgetId'] ?? null) ? $entry['widgetId'] : null;

            foreach (array_keys($entry) as $key) {
                if (! in_array($key, self::ENTRY_KEYS, true)) {
                    $problems[] = self::problem('ENVELOPE-028', "{$at}/{$key}", self::unknownKey($key, 'widget entry'), $widgetId);
                }
            }

            if (array_key_exists('tokens', $entry) && ! TokenShape::valid($entry['tokens'])) {
                $problems[] = self::problem(
                    'ENVELOPE-036',
                    "{$at}/tokens",
                    'A widget entry\'s tokens must map custom property names starting with -- to text values of at most 128 characters (ENVELOPE-036). Nothing was saved.',
                    $widgetId,
                );
            }

            if ($widgetId === null || $widgetId === '') {
                $problems[] = self::problem('ENVELOPE-007', "{$at}/widgetId", 'Every widget entry carries a non-empty string widgetId (ENVELOPE-007). Nothing was saved.');
            }

            $module = $entry['module'] ?? null;
            $row = $resolver->resolve($module);
            if ($module === ConformanceContentSeeder::MODULE || $row?->path === ConformanceContentSeeder::MODULE) {
                $problems[] = self::problem('host:probe-module', "{$at}/module", self::probeMessage(), $widgetId);
            } elseif ($row === null) {
                $problems[] = self::problem('host:module-not-installed', "{$at}/module", 'This entry names a module that is not installed on this host, so it could not render. Nothing was saved.', $widgetId);
            }

            if (! array_key_exists('config', $entry) || ! is_int($entry['configVersion'] ?? null) || $entry['configVersion'] < 1) {
                $problems[] = self::problem('ENVELOPE-029', "{$at}/configVersion", 'Every widget entry carries a config and an integer configVersion of at least 1 (ENVELOPE-029). Nothing was saved.', $widgetId);
            }

            if (array_key_exists('slots', $entry)) {
                array_push($problems, ...self::containerProblems($entry, $at, $widgetId, $row?->slot_timing === 'timeline'));
            } else {
                foreach (self::CONTAINER_KEYS as $key) {
                    if (array_key_exists($key, $entry)) {
                        $problems[] = self::problem('host:container-keys-without-slots', "{$at}/{$key}",
                            "\"{$key}\" is container structure (ENVELOPE-033..035), and this entry carries no slots, so it is not a container. Nothing was saved.", $widgetId);
                    }
                }
            }
        }

        return $problems;
    }

    /**
     * A container entry's own rules (L9): the slot list's shape and every label (ENVELOPE-031,
     * ENVELOPE-032, which closes F-31 for composed content), both policies from their closed
     * sets with `weighted` refused by name (ENVELOPE-033, ENVELOPE-034, CONTAINER-008, R8), and
     * `gates` a list. The relations between entries and the gate grammar are node's
     * (validateEnvelopeStructure and the viewer's checkGates).
     *
     * @param  array<string, mixed>  $entry
     * @return list<array<string, mixed>>
     */
    private static function containerProblems(array $entry, string $at, ?string $widgetId, bool $timed = false): array
    {
        $problems = [];
        $slots = $entry['slots'];

        if (! is_array($slots) || ! array_is_list($slots)) {
            $problems[] = self::problem('ENVELOPE-031', "{$at}/slots", 'A container\'s slots are a list, in the order the container presents them (ENVELOPE-031). Nothing was saved.', $widgetId);
        } else {
            foreach ($slots as $n => $slot) {
                $slotAt = "{$at}/slots/{$n}";
                if (! $slot instanceof stdClass) {
                    $problems[] = self::problem('ENVELOPE-031', $slotAt, 'Every slot is an object carrying a slotId, a childWidgetId and a label (ENVELOPE-031). Nothing was saved.', $widgetId);

                    continue;
                }
                foreach (array_keys(get_object_vars($slot)) as $key) {
                    if (! in_array($key, self::SLOT_KEYS, true)) {
                        $problems[] = self::problem('ENVELOPE-028', "{$slotAt}/{$key}", self::unknownKey((string) $key, 'slot'), $widgetId);
                    }
                }
                foreach (['slotId', 'childWidgetId'] as $key) {
                    if (! is_string($slot->{$key} ?? null) || $slot->{$key} === '') {
                        $problems[] = self::problem('ENVELOPE-031', "{$slotAt}/{$key}",
                            "Every slot carries a non-empty string {$key} (ENVELOPE-031)".($key === 'childWidgetId' ? ': choose the widget this slot holds' : '').'. Nothing was saved.', $widgetId);
                    }
                }
                if (($label = self::labelProblem($slot->label ?? null)) !== null) {
                    $problems[] = self::problem('ENVELOPE-032', "{$slotAt}/label", $label, $widgetId);
                }
                if (property_exists($slot, 'at') && ! self::usableTime($slot->at)) {
                    $problems[] = self::problem('ENVELOPE-044', "{$slotAt}/at",
                        'Write each slot\'s time as minutes and seconds, like 1:30. It is stored as a number of seconds, zero or more (ENVELOPE-044). Nothing was saved.', $widgetId);
                }
            }

            // MODULE-040 is webnubs/laravel's check; this page words its two faults for an author.
            foreach (SlotTimingCheck::slotFaults($timed, $slots, "{$at}/slots") as $fault) {
                $problems[] = self::problem('MODULE-040', $fault->pointer, $fault->code === 'slot-time-missing'
                    ? 'This container plays its slots on a timeline, so every slot needs a time. Nothing was saved.'
                    : 'This container shows its slots as steps, not on a timeline, so a slot can\'t carry a time. Nothing was saved.', $widgetId);
            }
        }

        $aggregation = $entry['aggregationPolicy'] ?? null;
        if ($aggregation === 'weighted') {
            $problems[] = self::problem('CONTAINER-008', "{$at}/aggregationPolicy",
                'The weighted policy needs a weight for every child, and nothing authors one (09-container.md §12), so the reference viewer refuses it and '
                .'shows learners a notice instead of the container. Choose mean, all-or-nothing or best-of. Nothing was saved.', $widgetId);
        } elseif (! in_array($aggregation, self::AGGREGATION_POLICIES, true)) {
            $problems[] = self::problem('ENVELOPE-033', "{$at}/aggregationPolicy",
                'A container carries an aggregation policy the author chose: mean, all-or-nothing or best-of (ENVELOPE-033). There is no default. Nothing was saved.', $widgetId);
        }

        if (! in_array($entry['unattemptedChildPolicy'] ?? null, self::UNATTEMPTED_POLICIES, true)) {
            $problems[] = self::problem('ENVELOPE-034', "{$at}/unattemptedChildPolicy",
                'A container carries an unattempted-child policy the author chose: exclude-from-denominator or count-as-zero (ENVELOPE-034). There is no default. Nothing was saved.', $widgetId);
        }

        if (array_key_exists('gates', $entry) && (! is_array($entry['gates']) || ! array_is_list($entry['gates']))) {
            $problems[] = self::problem('ENVELOPE-035', "{$at}/gates", 'A container\'s gates are a list of conditions (ENVELOPE-035). Nothing was saved.', $widgetId);
        }

        return $problems;
    }

    /** Whether an entry's module presents its slots on a timeline (MODULE-040). */
    private static function timed(array $entry): bool
    {
        return app(ModuleResolver::class)->resolve($entry['module'] ?? null)?->slot_timing === 'timeline';
    }

    /** ENVELOPE-044's time: a finite number of seconds, zero or more. JSON carries no infinities. */
    private static function usableTime(mixed $at): bool
    {
        return (is_int($at) || is_float($at)) && $at >= 0;
    }

    /** @param  list<mixed>  $slots */
    private static function everySlotTimed(array $slots): bool
    {
        foreach ($slots as $slot) {
            if (! $slot instanceof stdClass || ! property_exists($slot, 'at') || ! self::usableTime($slot->at)) {
                return false;
            }
        }

        return true;
    }

    /**
     * The "require answers to continue" gates: each slot opens when the slot before it is
     * complete. On a timed container that is what stops a learner passing an intermission they
     * have not answered (ENVELOPE-046 lets a gate look only backwards, which this always does).
     *
     * @param  list<mixed>  $slots
     * @return list<stdClass>
     */
    public static function answerChain(array $slots): array
    {
        $ids = [];
        foreach ($slots as $slot) {
            if ($slot instanceof stdClass && is_string($slot->slotId ?? null)) {
                $ids[] = $slot->slotId;
            }
        }
        $chain = [];
        for ($n = 1; $n < count($ids); $n++) {
            $chain[] = (object) ['slotId' => $ids[$n], 'observedSlotId' => $ids[$n - 1], 'aspect' => 'complete', 'equals' => true];
        }

        return $chain;
    }

    /**
     * Whether a gates value is the given list of conditions: the same conditions, in any order,
     * each with exactly a gate's four members, whether it arrived as an object or an array.
     */
    public static function sameGates(mixed $gates, array $chain): bool
    {
        if (! is_array($gates) || count($gates) !== count($chain)) {
            return false;
        }
        $key = function (mixed $gate): ?string {
            $gate = $gate instanceof stdClass ? get_object_vars($gate) : $gate;
            if (! is_array($gate) || array_diff(array_keys($gate), ['slotId', 'observedSlotId', 'aspect', 'equals']) !== [] || count($gate) !== 4) {
                return null;
            }

            return json_encode([$gate['slotId'], $gate['observedSlotId'], $gate['aspect'], $gate['equals']]);
        };
        $mine = array_map($key, array_values($gates));
        $theirs = array_map($key, $chain);
        if (in_array(null, $mine, true)) {
            return false;
        }
        sort($mine);
        sort($theirs);

        return $mine === $theirs;
    }

    /**
     * ENVELOPE-032's label: "a non-empty string of plain text". This host reads that as at
     * least one character that is not whitespace, no control character or Unicode line or
     * paragraph separator, and at most MAX_TITLE characters.
     */
    private static function labelProblem(mixed $label): ?string
    {
        return match (true) {
            ! is_string($label) => 'Every slot carries a label naming, for a reader, the widget it holds (ENVELOPE-032). Nothing was saved.',
            trim($label) === '' => 'A slot\'s label needs at least one character that is not a space: it is the name a reader navigates by (ENVELOPE-032). Nothing was saved.',
            mb_strlen($label) > self::MAX_TITLE => 'A slot\'s label is at most '.self::MAX_TITLE.' characters on this host. Nothing was saved.',
            preg_match(self::CONTROL, $label) !== 0 => 'A slot\'s label is plain text, with no control character or Unicode line or paragraph separator (ENVELOPE-032). Nothing was saved.',
            default => null,
        };
    }

    /**
     * Publish's per-entry gates (MIGRATE-035, then MIGRATE-044 before FORM-026, EntryPublisher's
     * order), for a list that already passed the whole-list rules.
     *
     * @param  list<array<string, mixed>>  $widgets
     * @return list<array<string, mixed>>
     *
     * @throws PublishUnavailable
     */
    private function publishProblems(ContentInstance $content, array $widgets): array
    {
        $resolver = app(ModuleResolver::class);
        $problems = [];

        foreach ($widgets as $i => $entry) {
            $module = $resolver->resolve($entry['module']);
            $widgetId = $entry['widgetId'];

            // A null installed number means the module shipped no form schema (FORM-001), and
            // there is nothing to compare against or check with.
            if ($module === null || $module->config_version === null) {
                continue;
            }

            if ($entry['configVersion'] !== $module->config_version) {
                $problems[] = self::problem('MIGRATE-035', "/widgets/{$i}/configVersion",
                    "\"{$widgetId}\" is at configVersion {$entry['configVersion']}, and \"{$module->path}\" is installed at configVersion "
                    ."{$module->config_version}. Content whose entry disagrees with its installed form schema cannot render (MIGRATE-035). "
                    .'Open it in its editor, which migrates it, then publish. Nothing was published.', $widgetId);

                continue;
            }

            // A module whose install record carries no form-schema row offers no editor
            // (AuthorController's rule) and has nothing to check against.
            $formSchema = $this->files->file($module, FileRole::FormSchema);
            if ($formSchema === null) {
                continue;
            }

            try {
                $verdict = $this->check->check($entry['config'], $this->files->verifiedBytes($formSchema));
            } catch (RuntimeException $e) { // a ContentCheckFailed, or bytes that no longer match their install record
                throw new PublishUnavailable($e->getMessage(), previous: $e);
            }

            $editUrl = route('author.widget.show', ['content' => $content, 'widget' => $widgetId]);

            if ($verdict['needsAttention'] !== []) {
                foreach ($verdict['needsAttention'] as $field) {
                    $problems[] = self::problem('MIGRATE-044', $field['pointer'],
                        "\"{$widgetId}\" needs attention at {$field['pointer']}: this field is required, has no default and has no value. "
                        .'Fill it in with the widget\'s editor, then publish (MIGRATE-044). Nothing was published.', $widgetId, $editUrl);
                }

                continue;
            }

            foreach ($verdict['errors'] as $error) {
                $problems[] = self::problem('FORM-055', $error['pointer'],
                    "\"{$widgetId}\" is invalid at ".($error['pointer'] === '' ? 'its root' : $error['pointer'])
                    .": {$error['message']} (FORM-055). Nothing was published.", $widgetId, $editUrl);
            }
        }

        return $problems;
    }

    // Identity ------------------------------------------------------------------------------

    /**
     * Every id a new or renamed widget must not take in this content: the authoring copy's,
     * the published copy's, and every widget id holding stored learner state here, so a new
     * id never silently adopts another widget's state (ENVELOPE-011, R10).
     *
     * @return array<string, true>
     */
    private function takenIds(ContentInstance $content): array
    {
        $ids = [];
        foreach ([...$content->authoringWidgets(), ...$content->widgets] as $entry) {
            if (is_string($entry['widgetId'] ?? null)) {
                $ids[$entry['widgetId']] = true;
            }
        }
        foreach (LearnerState::query()->where('content_id', $content->public_id)->distinct()->pluck('widget_id') as $id) {
            $ids[(string) $id] = true;
        }

        return $ids;
    }

    private function freshPublicId(string $title): string
    {
        return $this->ids->fresh($title, 'content', fn (string $id) => ContentInstance::withoutGlobalScopes()->where('public_id', $id)->exists());
    }

    /** @return array{rule: string, pointer: string, message: string}|null */
    private function moduleProblem(string $module): ?array
    {
        if ($module === ConformanceContentSeeder::MODULE) {
            return self::problem('host:probe-module', '', self::probeMessage());
        }
        if (! InstalledModule::current()->where('path', $module)->exists()) {
            return self::problem('host:module-not-installed', '', "\"{$module}\" is not an installed module. Nothing was added.");
        }

        return null;
    }

    /** @param list<array<string, mixed>> $widgets */
    private static function indexOf(array $widgets, string $widgetId): ?int
    {
        foreach ($widgets as $i => $entry) {
            if (($entry['widgetId'] ?? null) === $widgetId) {
                return $i;
            }
        }

        return null;
    }

    /** A copy sharing nothing with $value, through JSON in object mode (so `{}` stays `{}`). */
    private static function deepCopy(mixed $value): mixed
    {
        return json_decode(json_encode($value, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR), false, 512, JSON_THROW_ON_ERROR);
    }

    private static function moduleName(InstalledModule $module): string
    {
        $title = (string) preg_replace('/\.js\z/', '', $module->title);

        return trim($title) !== '' ? $title : basename($module->path, '.js');
    }

    /** @return array{rule: string, pointer: string, message: string}|null */
    private static function titleProblem(string $title): ?array
    {
        return match (true) {
            trim($title) === '' => self::problem('host:title', '/title', 'A title needs at least one character that is not a space. Nothing was created.'),
            mb_strlen($title) > self::MAX_TITLE => self::problem('host:title', '/title', 'A title is at most '.self::MAX_TITLE.' characters. Nothing was created.'),
            preg_match(self::CONTROL, $title) !== 0 => self::problem('host:title', '/title', 'A title may not contain a control character or a Unicode line or paragraph separator. Nothing was created.'),
            default => null,
        };
    }

    // Verdicts ------------------------------------------------------------------------------

    /** The rule a structure-check code is refused under. */
    private static function ruleFor(string $code): string
    {
        return match (true) {
            $code === 'duplicate-widget-id' => 'ENVELOPE-007',
            in_array($code, ['duplicate-slot-id', 'dangling-slot', 'double-claim', 'self-claim'], true) => 'ENVELOPE-031',
            $code === 'container-claims-container' => 'host:one-nesting-level',
            $code === 'gate-aspect-not-observable' => 'CONTAINER-028',
            $code === 'gate-observes-later-slot' => 'ENVELOPE-046',
            str_starts_with($code, 'slot-time') => 'ENVELOPE-045',
            str_starts_with($code, 'gate') => 'ENVELOPE-035',
            default => $code,
        };
    }

    /** The widgetId of the entry a `/widgets/<i>...` pointer names, when it has one. */
    private static function widgetIdAt(array $widgets, string $pointer): ?string
    {
        if (preg_match('#\A/widgets/(\d+)#', $pointer, $m) !== 1) {
            return null;
        }
        $id = $widgets[(int) $m[1]]['widgetId'] ?? null;

        return is_string($id) ? $id : null;
    }

    private static function unknownKey(string $key, string $where): string
    {
        return in_array(strtolower($key), self::POSITION_KEYS, true)
            ? "A {$where} carries \"{$key}\", which encodes a position. ENVELOPE-027 forbids any property that encodes order: order is the array's order and nothing else. ENVELOPE-028 refuses a property the specification does not define. Nothing was saved."
            : "A {$where} carries \"{$key}\", a property the specification does not define. ENVELOPE-028 refuses it rather than ignoring it. Nothing was saved.";
    }

    private static function probeMessage(): string
    {
        return 'The host conformance probe is test equipment, not a widget an author can compose. Nothing was added.';
    }

    /** @return array<string, mixed> */
    private static function problem(string $rule, string $pointer, string $message, ?string $widgetId = null, ?string $editUrl = null): array
    {
        return [
            'rule' => $rule,
            'pointer' => $pointer,
            'message' => $message,
            ...($widgetId === null ? [] : ['widgetId' => $widgetId]),
            ...($editUrl === null ? [] : ['editUrl' => $editUrl]),
        ];
    }

    /** @param list<array<string, mixed>> $problems */
    private static function refused(array $problems): array
    {
        return ['ok' => false, 'rule' => $problems[0]['rule'], 'message' => $problems[0]['message'], 'problems' => $problems];
    }

    private static function ok(?string $focus): array
    {
        return ['ok' => true, 'focus' => $focus];
    }

    /** What an operation's change answers: the whole new list, and the widget to focus. */
    private static function changed(array $widgets, ?string $focus): array
    {
        return ['ok' => true, 'widgets' => array_values($widgets), 'focus' => $focus];
    }
}
