<?php

namespace App\Grout\Authoring;

use App\Models\ContentInstance;
use Database\Seeders\ConformanceContentSeeder;
use Illuminate\Support\Facades\DB;
use stdClass;
use WebNubs\Laravel\Authoring\CheckUnavailable;
use WebNubs\Laravel\Authoring\DocumentCheck;
use WebNubs\Laravel\Authoring\DocumentProblem;
use WebNubs\Laravel\Authoring\WidgetName;
use WebNubs\Laravel\Delivery\Content\ModuleReferences;
use WebNubs\Laravel\Delivery\Content\ModuleResolver;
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
 * save() and publish() check the WHOLE document with webnubs/laravel's DocumentCheck, plus the two
 * rules that are this host's own: no conformance probe, and no label over MAX_TITLE characters. Any
 * problem refuses with nothing written and names the rule. A check that cannot run throws and
 * writes nothing.
 *
 * Every method answers `['ok' => true, ...]` or
 * `['ok' => false, 'rule' => string, 'message' => string, 'problems' => list<problem>]`, where a
 * problem is `{rule, pointer, message, widgetId?}`, `pointer` is whole-document, `rule` is the
 * first problem's, and so is `message`, except that settings problems are counted. No method reads or writes a learner state, event or
 * incident row, apart from reading which widget ids hold stored state, so a new id never adopts
 * another widget's state.
 *
 * Not final, so a test can bind a double.
 */
class ContentComposer
{
    /** The longest title, and the longest label on a slot, accepted. */
    public const MAX_TITLE = 200;

    /** C0 and C1 controls, and the two Unicode line and paragraph separators. */
    private const CONTROL = '/[\x{0000}-\x{001F}\x{007F}-\x{009F}\x{2028}\x{2029}]/u';

    public function __construct(
        private readonly DocumentCheck $check,
        private readonly ModuleResolver $modules,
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
     * @throws CheckUnavailable the check could not run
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
                    'module' => app(ModuleReferences::class)->for($root),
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
                // Settings that no longer pass are copied as they are, for the author to put right.
                try {
                    $problems = array_values(array_filter($this->check($draft, $metadata), fn (array $problem) => ! in_array($problem['rule'], ['MIGRATE-035', 'FORM-055'], true)));
                } catch (CheckUnavailable) {
                    // Only the settings need a widget's files, and they are read once the rest is sound.
                    $problems = $this->hostProblems($draft);
                }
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
     * Copy the draft to `widgets`, after every check a save runs, and with nothing left unfinished
     * (MIGRATE-044). Every problem across every entry is reported. No draft is a no-op.
     * MIGRATE-045 holds: nothing here gates opening or rendering.
     *
     * @return array{ok: true, focus: null}|array{ok: false, rule: string, message: string, problems: list<array<string, mixed>>}
     *
     * @throws CheckUnavailable the check could not run
     */
    public function publish(ContentInstance $content): array
    {
        return DB::transaction(function () use ($content) {
            $fresh = ContentInstance::whereKey($content->getKey())->firstOrFail();
            if (! $fresh->hasDraft()) {
                return self::ok(null);
            }
            $widgets = $fresh->authoringWidgets();
            $problems = $this->check($widgets, $fresh->authoringMetadata(), finished: true);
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
     * A required field with no value is saved, because a draft may be unfinished, and refused at
     * publish (MIGRATE-044).
     *
     * @param  list<array<string, mixed>>  $widgets  entries as object-mode decoded, shallowly converted
     *
     * @throws CheckUnavailable the check could not run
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
     * What a save checks, without writing: this host's two rules, then the package's whole-document
     * check. Empty when a save would be accepted. $finished asks a publish's question too: nothing
     * left without a value. An empty document is accepted either way, as it always has been here.
     *
     * @param  list<array<string, mixed>>  $widgets
     * @param  stdClass|null  $metadata  the document's metadata, which asset-ref fields check against
     * @return list<array<string, mixed>>
     *
     * @throws CheckUnavailable the check could not run
     */
    public function check(array $widgets, ?stdClass $metadata = null, bool $finished = false): array
    {
        $verdict = $this->check->check(json_encode(
            ['widgets' => array_map(fn (array $entry) => (object) $entry, array_values($widgets)), ...($metadata === null ? [] : ['metadata' => $metadata])],
            JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR,
        ));
        $unfinished = $finished ? array_filter($verdict->unfinished, fn (DocumentProblem $p) => $p->rule !== 'document:empty') : [];

        return [
            ...$this->hostProblems($widgets),
            ...array_map(fn (DocumentProblem $p) => self::problem($p->rule, $p->pointer, $p->message, $p->widgetId), [...$verdict->problems, ...$unfinished]),
        ];
    }

    /**
     * The two rules that are this host's own.
     *
     * @param  list<array<string, mixed>>  $widgets
     * @return list<array<string, mixed>>
     */
    private function hostProblems(array $widgets): array
    {
        $problems = [];
        foreach (array_values($widgets) as $i => $entry) {
            $widgetId = is_string($entry['widgetId'] ?? null) ? $entry['widgetId'] : null;
            $module = $entry['module'] ?? null;
            if ($module === ConformanceContentSeeder::MODULE || $this->modules->resolve($module)?->path === ConformanceContentSeeder::MODULE) {
                $problems[] = self::problem('host:probe-module', "/widgets/{$i}/module", self::probeMessage(), $widgetId);
            }
            foreach (is_array($entry['slots'] ?? null) ? $entry['slots'] : [] as $n => $slot) {
                $label = is_object($slot) ? ($slot->label ?? null) : null;
                if (is_string($label) && mb_strlen($label) > self::MAX_TITLE) {
                    $problems[] = self::problem('host:label', "/widgets/{$i}/slots/{$n}/label", 'A label is at most '.self::MAX_TITLE.' characters on this host.', $widgetId);
                }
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
        $first = $problems[0];
        // A problem in a widget's settings says what to do and not where ("This is required."): the
        // list under this message names the field.
        $message = in_array($first['rule'], ['FORM-055', 'MIGRATE-044'], true)
            ? (count($problems) === 1 ? '1 thing needs fixing.' : count($problems).' things need fixing.')
            : $first['message'];

        return ['ok' => false, 'rule' => $first['rule'], 'message' => $message, 'problems' => $problems];
    }

    private static function ok(?string $focus): array
    {
        return ['ok' => true, 'focus' => $focus];
    }
}
