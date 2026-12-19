<?php

namespace App\Models;

use App\Casts\AsContentWidgets;
use App\Casts\AsJsonObject;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use stdClass;

/**
 * A piece of authored content. INERT JSON — never a code carrier.
 *
 * Each widget names its module by installed path, not by URL or origin; the
 * host resolves that to an origin and a digest at render time. That is what
 * lets the same content render against a CDN or a self-hosted mirror with
 * nothing in the content changing.
 *
 * @property string $public_id the contentInstanceId the viewer sees
 * @property string $title
 * @property int $schema_version
 * @property bool $conformance true only for the host conformance tier's probe content (ConformanceContentSeeder)
 * @property list<array{widgetId: string, module: string, config: mixed, configVersion: int}> $widgets
 *                                                                                                     `config` is exactly as authored: a JSON object is a stdClass, a JSON array a list (AsContentWidgets)
 *                                                                                                     THE PUBLISHED ENVELOPE: the only list the render path, the state and event routes, the operator page and the conformance tier read
 * @property list<array<string, mixed>>|null $draft_widgets the author page's working copy (R2): null when
 *                                                          nothing is pending, `[]` for a draft with no widgets. Read and written ONLY
 *                                                          through authoringWidgets(), hasDraft(), replaceAuthoringWidgets(),
 *                                                          writeDraft(), publishDraft() and discardDraft(), and by App\Grout\Authoring\ContentComposer.
 * @property stdClass|null $metadata the published envelope's metadata (`assets` and the rest), object mode
 * @property stdClass|null $draft_metadata the draft's metadata; meaningful only while a draft exists
 */
class ContentInstance extends Model
{
    /**
     * `draft_widgets` is fillable for ContentComposer::create alone, which builds every value it
     * passes; no request array ever reaches fill() or create() (T-g4h-09).
     */
    protected $fillable = ['public_id', 'title', 'schema_version', 'conformance', 'widgets', 'draft_widgets', 'metadata', 'draft_metadata'];

    /**
     * Conformance content exists only where `grout.conformance.enabled` is strictly true (D-08).
     *
     * A global scope rather than a check per route, so every lookup agrees: route binding on
     * `public_id` (the content, operator and state pages), the events and incidents form
     * requests, and anything added later. With the gate off a conformance row is not found, so
     * each of those answers 404 exactly as for content that does not exist. A string "true" is
     * not true, as for the authoring gate.
     */
    protected static function booted(): void
    {
        static::addGlobalScope('conformance', function (Builder $query): void {
            if (config('grout.conformance.enabled') !== true) {
                $query->where($query->qualifyColumn('conformance'), false);
            }
        });
    }

    protected function casts(): array
    {
        return [
            'schema_version' => 'integer',
            'conformance' => 'boolean',
            'widgets' => AsContentWidgets::class,
            // The same cast, so a draft's `{}` config survives exactly as `widgets`' does (L11).
            'draft_widgets' => AsContentWidgets::class,
            'metadata' => AsJsonObject::class,
            'draft_metadata' => AsJsonObject::class,
        ];
    }

    public function getRouteKeyName(): string
    {
        return 'public_id';
    }

    /**
     * The list an author edits: the draft when one exists, otherwise the published `widgets`
     * (R3). Never the render path's input; the package's delivery reads `widgets`.
     *
     * @return list<array<string, mixed>>
     */
    public function authoringWidgets(): array
    {
        return $this->draft_widgets ?? $this->widgets;
    }

    /** The metadata an author edits: the draft's while a draft exists, otherwise the published. */
    public function authoringMetadata(): ?stdClass
    {
        return $this->hasDraft() ? $this->draft_metadata : $this->metadata;
    }

    /** Whether composition changes are pending that learners do not see yet. */
    public function hasDraft(): bool
    {
        return $this->draft_widgets !== null;
    }

    /**
     * Part 2's write target (R3): the draft when one exists, so a save under a pending draft
     * joins it rather than overwriting the published copy; otherwise `widgets`, exactly as
     * before the draft existed.
     *
     * @param  list<array<string, mixed>>  $widgets
     */
    public function replaceAuthoringWidgets(array $widgets): void
    {
        if ($this->hasDraft()) {
            $this->draft_widgets = $widgets;
        } else {
            $this->widgets = $widgets;
        }
    }

    /**
     * A composition write: always the draft, creating it on first use.
     *
     * @param  list<array<string, mixed>>  $widgets
     */
    public function writeDraft(array $widgets, ?stdClass $metadata = null): void
    {
        $this->draft_widgets = $widgets;
        $this->draft_metadata = $metadata;
    }

    /**
     * Publish: the draft's stored bytes become `widgets`' stored bytes, byte for byte (the raw
     * attribute is copied, not re-encoded), and the draft is cleared. The caller saves.
     */
    public function publishDraft(): void
    {
        if (! $this->hasDraft()) {
            return;
        }
        $this->attributes['widgets'] = $this->attributes['draft_widgets'];
        $this->attributes['metadata'] = $this->attributes['draft_metadata'] ?? null;
        $this->draft_widgets = null;
        $this->draft_metadata = null;
    }

    /** Discard: clear the draft; the published copy is untouched. The caller saves. */
    public function discardDraft(): void
    {
        $this->draft_widgets = null;
        $this->draft_metadata = null;
    }

    /**
     * Whether this envelope names the widget. Strict: a widgetId is an opaque string
     * (ENVELOPE-007), so `"1"` never matches `1` and nothing is normalised.
     */
    public function hasWidget(string $widgetId): bool
    {
        foreach ($this->widgets as $widget) {
            if (($widget['widgetId'] ?? null) === $widgetId) {
                return true;
            }
        }

        return false;
    }

    /**
     * Each container entry's structure, for DISPLAY ONLY (the operator page).
     *
     * This never feeds the learner page's grout-data, which stays the package's
     * verbatim pass-through. It is a projection that tolerates whatever an author stored: an
     * entry counts as a container when its `slots` key holds a JSON array, and a slot member's
     * `slotId`, `label` or `childWidgetId` is its string value or null. The two policies and
     * `gates` are copied as stored, and only when present.
     *
     * @return list<array{
     *     widgetId: ?string,
     *     slots: list<array{slotId: ?string, label: ?string, childWidgetId: ?string}>,
     *     aggregationPolicy?: mixed,
     *     unattemptedChildPolicy?: mixed,
     *     gates?: mixed,
     * }>
     */
    public function containers(): array
    {
        $containers = [];

        foreach ($this->widgets as $widget) {
            if (! array_key_exists('slots', $widget) || ! is_array($widget['slots']) || ! array_is_list($widget['slots'])) {
                continue;
            }

            $container = [
                'widgetId' => is_string($widget['widgetId'] ?? null) ? $widget['widgetId'] : null,
                'slots' => array_map(fn (mixed $slot): array => [
                    'slotId' => self::stringMember($slot, 'slotId'),
                    'label' => self::stringMember($slot, 'label'),
                    'childWidgetId' => self::stringMember($slot, 'childWidgetId'),
                ], $widget['slots']),
            ];

            foreach (['aggregationPolicy', 'unattemptedChildPolicy', 'gates'] as $key) {
                if (array_key_exists($key, $widget)) {
                    $container[$key] = $widget[$key];
                }
            }

            $containers[] = $container;
        }

        return $containers;
    }

    private static function stringMember(mixed $member, string $name): ?string
    {
        return $member instanceof \stdClass && is_string($member->{$name} ?? null) ? $member->{$name} : null;
    }
}
