<?php

namespace App\Grout\Authoring;

use App\Models\ContentInstance;
use Database\Seeders\ConformanceContentSeeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use stdClass;
use WebNubs\Laravel\Delivery\Content\ModuleResolver;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * Every write to a content instance (nested containers, part 2): create content with its root
 * widget, save the whole document the author page's editor hands back, publish, discard. The
 * controllers own only the HTTP concerns and call one method here per endpoint. Structure is
 * the editor's: nothing here adds, moves or removes a widget on its own.
 *
 * ── THE WORKING COPY (R2) ──
 *
 * Every save lands in `draft_widgets` and `draft_metadata`, the content's working copy.
 * Learners keep seeing `widgets` until publish() checks the draft and copies it over in one
 * transaction. That separation is what lets an entry that needs attention be SAVED while
 * content carrying one is never PUBLISHED (MIGRATE-044), and nothing gates opening or rendering
 * on needs-attention (MIGRATE-045). This class and ContentInstance are the only code under app/
 * that names the draft columns.
 *
 * ── EVERY WRITE IS VALIDATED WHOLE, AND REFUSED WHOLE ──
 *
 * save() and publish() check the WHOLE document: first the host's own rules (key sets, ids,
 * installed modules, slot labels and policies), then StructureCheck (the structure, the gates
 * and each container's agreement with its slots), then each entry's settings. Any problem
 * refuses with nothing written and names the rule. A check that cannot run throws and writes
 * nothing.
 *
 * Every method answers `['ok' => true, ...]` or
 * `['ok' => false, 'rule' => string, 'message' => string, 'problems' => list<problem>]`, where a
 * problem is `{rule, pointer, message, widgetId?}`, `pointer` is whole-document, and `rule` and
 * `message` are the first problem's. No method reads or writes a learner state, event or
 * incident row, apart from reading which widget ids hold stored state, so a new id never adopts
 * another widget's state.
 *
 * Not final, so a test can bind a double.
 */
class ContentComposer
{
    /** Every key a widget entry may carry (§§4, 11, 12). Anything else is ENVELOPE-028. */
    public const ENTRY_KEYS = ['widgetId', 'module', 'config', 'configVersion', 'slots', 'aggregationPolicy', 'unattemptedChildPolicy', 'gates', 'tokens'];

    /** A slot member's keys, exactly (ENVELOPE-031, ENVELOPE-032). */
    private const SLOT_KEYS = ['slotId', 'childWidgetId', 'label'];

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

    /** Whether a module is a container: its form schema has a slot field (FORM-058, recorded at install). */
    public function slotBearing(InstalledModule $module): bool
    {
        return is_array($module->slot_fields) && $module->slot_fields !== [];
    }

    // Operations ----------------------------------------------------------------------------

    /**
     * New content with a fresh contentInstanceId (ENVELOPE-006, ENVELOPE-010) and nothing
     * published. Its draft is `[]`, or, with $copyOf, the source's authoring copy (R15): widget
     * ids are kept, because learner state is keyed by the (content, widgetId) tuple
     * (ENVELOPE-011, ENVELOPE-012) and the same ids in a new instance collide with nothing. No
     * learner state is copied. A copy is checked whole before it is written, like every other
     * write. With $module instead, the draft is one root entry of that installed module: a
     * legible fresh widgetId, its `{url, integrity}` reference, config `{}` at the installed
     * configVersion (or 1 with no form schema), and, for a container, `slots: []` with no
     * policies: ENVELOPE-033/034 want the author's choice, which the editor asks for. That entry
     * is unfinished by design and is not checked here; the first save checks it.
     *
     * @return array{ok: true, publicId: string}|array{ok: false, rule: string, message: string, problems: list<array<string, mixed>>}
     *
     * @throws ContentCheckFailed
     */
    public function create(string $title, ?string $copyOf = null, ?string $module = null): array
    {
        if (($problem = self::titleProblem($title)) !== null) {
            return self::refused([$problem]);
        }

        $root = null;
        if ($module !== null) {
            if (($refusal = $this->moduleProblem($module)) !== null) {
                return self::refused([$refusal]);
            }
            $root = InstalledModule::current()->where('path', $module)->sole();
        }

        return DB::transaction(function () use ($title, $copyOf, $root) {
            $draft = [];
            if ($root !== null) {
                $entry = [
                    'widgetId' => $this->ids->fresh(self::moduleName($root), 'widget', fn () => false),
                    // The spec's {url, integrity}: the hash names the module, so moving or updating
                    // it later cannot change what this entry renders.
                    'module' => app(EditorModuleReference::class)->for($root),
                    'config' => new stdClass,
                    'configVersion' => $root->config_version ?? 1,
                ];
                if ($this->slotBearing($root)) {
                    $entry['slots'] = [];
                }
                $draft = [$entry];
            }
            $metadata = null;
            if ($copyOf !== null) {
                // Conformance content is never a source, whatever the gate says (R13).
                $source = ContentInstance::query()->where('public_id', $copyOf)->where('conformance', false)->first();
                if ($source === null) {
                    return self::refused([self::problem('host:no-such-content', '/copyOf', "There is no content \"{$copyOf}\" to copy. Nothing was created.")]);
                }
                $draft = $source->authoringWidgets();
                $metadata = $source->authoringMetadata();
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
                'draft_metadata' => $metadata,
            ]);

            return ['ok' => true, 'publicId' => $publicId];
        });
    }

    /** Throw the draft away; the published copy is untouched. No draft is a no-op. */
    public function discard(ContentInstance $content): array
    {
        return DB::transaction(function () use ($content) {
            $fresh = ContentInstance::whereKey($content->getKey())->firstOrFail();
            // Discarding goes back to the published copy. Content never published has none, and
            // discarding its draft would leave it with no widgets and nothing to add one with.
            if ($fresh->hasDraft() && $fresh->widgets === []) {
                return self::refused([self::problem('host:never-published', '',
                    'This content has never been published, so there is no published copy to go back to. The draft was kept.')]);
            }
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
    public function publish(ContentInstance $content): array
    {
        return DB::transaction(function () use ($content) {
            $fresh = ContentInstance::whereKey($content->getKey())->firstOrFail();
            if (! $fresh->hasDraft()) {
                return self::ok(null);
            }
            $widgets = $fresh->authoringWidgets();
            $problems = $this->problems($widgets);
            if ($problems === []) {
                $problems = $this->settingsProblems($widgets, true, $fresh->authoringMetadata());
            }
            if ($problems !== []) {
                return self::refused($problems);
            }

            $fresh->publishDraft();
            $fresh->save();

            return self::ok(null);
        });
    }

    // The one write path --------------------------------------------------------------------

    /**
     * The author page's save: the whole document the editor hands back, `{widgets, metadata?}`,
     * checked whole and written to the draft in one transaction (SQLite takes its write lock at
     * BEGIN, so the last write wins and nothing interleaves between the check and the write).
     *
     * The checks: the host's own rules (key sets, ids, installed modules, container labels and
     * policies), then the structure, gates and every container's agreement with its slots
     * (EnvelopeCheck, ENVELOPE-042, ENVELOPE-043, ENVELOPE-048, from the slot fields recorded at
     * install, FORM-058), then each entry's settings: its configVersion is the installed one
     * (MIGRATE-035) and the browser's validator accepts it (FORM-055). A required field with no
     * value is saved (a draft may be unfinished) and refused at publish (MIGRATE-044).
     *
     * @param  list<array<string, mixed>>  $widgets  entries as object-mode decoded, shallowly converted
     *
     * @throws ContentCheckFailed the structure check could not run
     * @throws PublishUnavailable a settings check could not run
     */
    public function save(ContentInstance $content, array $widgets, ?stdClass $metadata): array
    {
        return DB::transaction(function () use ($content, $widgets, $metadata) {
            $fresh = ContentInstance::whereKey($content->getKey())->firstOrFail();

            $problems = $this->check($widgets, $metadata);
            if ($problems !== []) {
                return self::refused($problems);
            }

            $fresh->writeDraft(array_values($widgets), $metadata);
            $fresh->save();

            return self::ok(null);
        });
    }

    /**
     * What a save checks, without writing: the whole-list rules, then (when those pass) each
     * entry's settings. Empty when a save would be accepted.
     *
     * @param  list<array<string, mixed>>  $widgets
     * @param  stdClass|null  $metadata  the document's metadata, which asset-ref fields check against
     * @return list<array<string, mixed>>
     *
     * @throws ContentCheckFailed the structure check could not run
     * @throws PublishUnavailable a settings check could not run
     */
    public function check(array $widgets, ?stdClass $metadata = null): array
    {
        $problems = $this->problems($widgets);

        return $problems !== [] ? $problems : $this->settingsProblems($widgets, false, $metadata);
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
            $fault['message'],
            self::widgetIdAt($widgets, $fault['pointer']),
        ), $this->structure->check($widgets, self::slotFieldsFor(...)));
    }

    /**
     * Where an entry's module keeps its slot ids, as recorded at install (FORM-058): null when the
     * module is not installed (the host's own rule names that), else the recorded fields, none
     * for a module recorded without any.
     *
     * @return list<array{pattern: string, containers: bool}>|null
     */
    private static function slotFieldsFor(object $entry): ?array
    {
        $row = app(ModuleResolver::class)->resolve($entry->module ?? null);

        return $row === null ? null : ($row->slot_fields ?? []);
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
                array_push($problems, ...self::containerProblems($entry, $at, $widgetId));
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
    private static function containerProblems(array $entry, string $at, ?string $widgetId): array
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
     * Each entry's settings (MIGRATE-035, then MIGRATE-044 before FORM-055, EntryPublisher's
     * order), for a list that already passed the whole-list rules. Pointers are whole-document
     * (`/widgets/<i>/config/...`), as the editor's `problems` prop reads them. MIGRATE-044 is
     * a publish gate only.
     *
     * @param  list<array<string, mixed>>  $widgets
     * @param  stdClass|null  $metadata  the document's metadata, which asset-ref fields check against
     * @return list<array<string, mixed>>
     *
     * @throws PublishUnavailable
     */
    private function settingsProblems(array $widgets, bool $publishing, ?stdClass $metadata): array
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
                    .'Reload the editor, which migrates it, then save. '.($publishing ? 'Nothing was published.' : 'Nothing was saved.'), $widgetId);

                continue;
            }

            // A module whose install record carries no form-schema row offers no editor
            // (AuthorController's rule) and has nothing to check against.
            $formSchema = $this->files->file($module, FileRole::FormSchema);
            if ($formSchema === null) {
                continue;
            }

            try {
                $verdict = $this->check->check($entry['config'], $this->files->verifiedBytes($formSchema), $metadata);
            } catch (RuntimeException $e) { // a ContentCheckFailed, or bytes that no longer match their install record
                throw new PublishUnavailable($e->getMessage(), previous: $e);
            }

            $nothing = $publishing ? 'Nothing was published.' : 'Nothing was saved.';

            // A draft may be unfinished: a required field with no value is saved, and refused
            // only at publish (MIGRATE-044). Validation is not run on such a config, since the
            // missing values would be reported again as errors.
            if ($verdict['needsAttention'] !== []) {
                if ($publishing) {
                    foreach ($verdict['needsAttention'] as $field) {
                        $problems[] = self::problem('MIGRATE-044', "/widgets/{$i}/config{$field['pointer']}",
                            "\"{$widgetId}\" needs attention at {$field['pointer']}: this field is required, has no default and has no value. "
                            .'Fill it in, then publish (MIGRATE-044). Nothing was published.', $widgetId);
                    }
                }

                continue;
            }

            foreach ($verdict['errors'] as $error) {
                $problems[] = self::problem('FORM-055', "/widgets/{$i}/config{$error['pointer']}",
                    "\"{$widgetId}\" is invalid at ".($error['pointer'] === '' ? 'its root' : $error['pointer'])
                    .": {$error['message']} (FORM-055). {$nothing}", $widgetId);
            }
        }

        return $problems;
    }

    // Identity ------------------------------------------------------------------------------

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
            in_array($code, ['duplicate-slot-id', 'dangling-slot', 'self-claim'], true) => 'ENVELOPE-031',
            $code === 'double-claim' => 'ENVELOPE-040',
            $code === 'claim-cycle' => 'ENVELOPE-047',
            $code === 'gate-aspect-not-observable' => 'CONTAINER-028',
            in_array($code, ['config-slot-missing', 'config-slot-unknown', 'config-slot-repeated', 'slot-order', 'slots-without-slot-field'], true) => "envelope:{$code}",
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
    private static function problem(string $rule, string $pointer, string $message, ?string $widgetId = null): array
    {
        return [
            'rule' => $rule,
            'pointer' => $pointer,
            'message' => $message,
            ...($widgetId === null ? [] : ['widgetId' => $widgetId]),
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
}
