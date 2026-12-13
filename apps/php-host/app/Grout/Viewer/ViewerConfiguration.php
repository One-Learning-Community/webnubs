<?php

namespace App\Grout\Viewer;

use App\Models\ContentInstance;
use App\Models\WidgetTheme;
use Illuminate\Support\Collection;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * Builds the three things `createViewer` takes besides a root element.
 *
 *  - origins   NAME -> base URL. Content names an origin, never carries one
 *              (INTEGRITY-009/-010), so a mirror is VERIFIABLE by hash rather
 *              than TRUSTED by location. Swapping one in changes this table.
 *  - manifest  keyed by digest. The viewer digests what it fetched and only
 *              imports a digest it finds here — i.e. one that was installed.
 *              Each entry is `{title}`, plus `configVersion` when the module was
 *              installed with a form schema (webnubs_installed_modules.config_version).
 *              The reference viewer accepts that number and never compares it
 *              (its manifest entries are `{title, configVersion}`, but it reads
 *              only the title), so it is supplied for a viewer that will.
 *
 * This class reads `webnubs_installed_modules` columns only. It never reads a module's
 * authoring files (`webnubs_installed_module_files`) or any authoring path, so nothing
 * authoring-only, the migrations entry above all, can reach a learner page
 * (MIGRATE-011).
 *  - content   the envelope, with each widget's module resolved from its
 *              logical path to { origin, path, integrity }, where `path` is the
 *              content-addressed served path (`./widgets/<hex16>/<file>`).
 *
 * A container entry also carries the four keys of 02-content-envelope.md §11: `slots`,
 * `aggregationPolicy`, `unattemptedChildPolicy` and `gates` (ENVELOPE-031..035). Each is
 * copied per key, verbatim, only when the stored entry has it: a present null stays null,
 * `[]` stays `[]`, and an absent key stays absent, because a container with no children and
 * an entry that is not a container are different facts.
 *
 * MIGRATE-035 IS checked here, and this host is its enforcement point. The reference viewer
 * accepts `configVersion` in its manifest entries but never compares it with an entry's, so if the
 * host did not refuse a mismatch nothing would. An entry whose `configVersion` is not identical to
 * its module's installed form schema's makes the content invalid, and the whole page is refused
 * under ENVELOPE-005 (ConfigVersionMismatch), container children included. MIGRATE-034 still
 * holds: nothing on this path migrates.
 *
 * previewFor() is the author page's preview of one entry OF THE AUTHORING COPY (the composition
 * draft when one exists, ContentInstance::authoringWidgets): the same resolution, the same origins
 * and manifest, the edited entry exempt from the MIGRATE-035 comparison (it is being migrated),
 * and a container's children after it, compared as here. It too reads `webnubs_installed_modules` only.
 *
 * The container keys are deliberately NOT checked here. The reference viewer is the enforcement point: it
 * refuses a dangling, doubly claimed or self-claimed child, a duplicate slotId, a policy
 * outside the closed sets and a gate outside the grammar, at the container's own place, and
 * renders the rest of the page. A second checker here would be one more thing to drift.
 */
final readonly class ViewerConfiguration
{
    private const ORIGIN = 'primary';

    /** §11's container keys, in the order they are emitted after `configVersion`. */
    private const CONTAINER_KEYS = ['slots', 'aggregationPolicy', 'unattemptedChildPolicy', 'gates'];

    public function __construct(private string $publicPath) {}

    /**
     * A served path is emitted only when it is exactly `dirname(path)/<16 lowercase hex>/basename(path)`.
     * It comes from the DB, so it is checked rather than trusted, and the logical path stays the
     * identity: a served path that is not derived from it is never a URL.
     */
    private static function isDerivedServedPath(InstalledModule $module): bool
    {
        if (! is_string($module->served_path)) {
            return false;
        }

        $pattern = '#^'.preg_quote(dirname($module->path), '#').'/[0-9a-f]{16}/'.preg_quote(basename($module->path), '#').'$#D';

        return preg_match($pattern, $module->served_path) === 1;
    }

    /** @return array{origins: array<string, string>, manifest: array<string, array{title: string, configVersion?: int}>, tokens: object, content: array<string, mixed>} */
    public function for(ContentInstance $content): array
    {
        $installed = InstalledModule::all()->keyBy('path');

        return [
            'origins' => $this->origins(),
            'manifest' => self::manifest($installed),
            'tokens' => self::hostThemes($installed),
            'content' => [
                'schemaVersion' => $content->schema_version,
                'contentInstanceId' => $content->public_id,
                'widgets' => array_map(fn (array $widget) => self::entry($widget, $installed, true), $content->widgets),
            ],
        ];
    }

    /**
     * What the author page's preview hands the runtime viewer for one entry (D-09).
     *
     * Origins and manifest are exactly for()'s. `content` carries the edited entry, resolved as
     * the render path resolves it but WITHOUT the MIGRATE-035 comparison: the author page is
     * where an entry at another configVersion is opened and migrated (MIGRATE-033, MIGRATE-045),
     * and the preview only ever renders the migrated config at the installed number. When that
     * entry is a container (a list `slots`), it is followed by each entry its slots name by
     * `childWidgetId`, in content order, resolved WITH the comparison, as the render path would.
     *
     * @return array{origins: array<string, string>, manifest: array<string, array{title: string, configVersion?: int}>, tokens: object, content: array<string, mixed>}
     */
    public function previewFor(ContentInstance $content, string $widgetId): array
    {
        $installed = InstalledModule::all()->keyBy('path');
        // The author page previews the AUTHORING copy (quick task 260928-g4h, R3): the draft when
        // one exists. for() above reads the published `widgets` only.
        $widgets = $content->authoringWidgets();
        $edited = null;
        foreach ($widgets as $widget) {
            if (($widget['widgetId'] ?? null) === $widgetId) {
                $edited = $widget;
                break;
            }
        }
        if ($edited === null) {
            throw new \InvalidArgumentException("Content \"{$content->public_id}\" has no widget \"{$widgetId}\".");
        }

        $children = [];
        if (array_key_exists('slots', $edited) && is_array($edited['slots']) && array_is_list($edited['slots'])) {
            foreach ($edited['slots'] as $slot) {
                if ($slot instanceof \stdClass && is_string($slot->childWidgetId ?? null)) {
                    $children[$slot->childWidgetId] = true;
                }
            }
        }

        $previewed = [self::entry($edited, $installed, false)];
        foreach ($widgets as $widget) {
            if (is_string($widget['widgetId'] ?? null) && $widget['widgetId'] !== $widgetId && isset($children[$widget['widgetId']])) {
                $previewed[] = self::entry($widget, $installed, true);
            }
        }

        return [
            'origins' => $this->origins(),
            'manifest' => self::manifest($installed),
            'tokens' => self::hostThemes($installed),
            'content' => [
                'schemaVersion' => $content->schema_version,
                'contentInstanceId' => $content->public_id,
                'widgets' => $previewed,
            ],
        ];
    }

    /**
     * What the composition page's Publish asks each widget about (LIFECYCLE-031): every entry
     * of the AUTHORING copy, resolved as the render path resolves it but without the
     * MIGRATE-035 comparison (the server's own Publish check refuses a stale configVersion),
     * with the origins and the install record the viewer's loader needs. An entry whose module
     * cannot be resolved (not installed, or recorded without a served path) is carried in
     * `unresolved` with the reason, and the page refuses it by widgetId: it cannot be asked.
     *
     * @return array{origins: array<string, string>, manifest: array<string, mixed>, content: array{widgets: list<array<string, mixed>>}, unresolved: list<array{widgetId: string, message: string}>}
     */
    public function draftFor(ContentInstance $content): array
    {
        $installed = InstalledModule::all()->keyBy('path');
        $widgets = [];
        // An entry the viewer could not load is NAMED, not dropped: the page cannot ask a widget it
        // cannot load, and an entry it was never told about would publish unchecked.
        $unresolved = [];
        foreach ($content->authoringWidgets() as $widget) {
            try {
                $widgets[] = self::entry($widget, $installed, false);
            } catch (ModuleNotInstalled $e) {
                $unresolved[] = ['widgetId' => $e->widgetId, 'message' => $e->getMessage()];
            }
        }

        // Only the modules this draft uses: the page needs no record of anything else installed.
        $used = array_flip(array_map(fn (array $entry) => $entry['module']['integrity'], $widgets));

        return [
            'origins' => $this->origins(),
            'manifest' => array_intersect_key(self::manifest($installed), $used),
            'content' => ['widgets' => $widgets],
            'unresolved' => $unresolved,
        ];
    }

    /**
     * The host's theme for one widget by its logical path: its values and whether authors'
     * values are let through. No row: no values, and authors may theme it.
     *
     * @return array{values: array<string, string>, authorTheming: bool}
     */
    public function hostTheme(string $path): array
    {
        $theme = WidgetTheme::where('path', $path)->first();

        return $theme === null
            ? ['values' => [], 'authorTheming' => true]
            : ['values' => $theme->values, 'authorTheming' => $theme->author_theming];
    }

    /**
     * createViewer's `tokens` option (ENVELOPE-038): each installed module's host theme, keyed by
     * its digest like the manifest. Only modules with a theme. An object, as is each `values`, even
     * when empty: the viewer refuses a list (`[]` is what an empty PHP array encodes to).
     *
     * @param  Collection<string, InstalledModule>  $installed
     * @return object<string, array{values: object, authorTheming: bool}>
     */
    private static function hostThemes(Collection $installed): object
    {
        $themes = [];
        foreach (WidgetTheme::whereIn('path', $installed->keys())->get() as $theme) {
            $themes[(string) $installed->get($theme->path)->integrity] = [
                'values' => (object) $theme->values,
                'authorTheming' => $theme->author_theming,
            ];
        }

        return (object) $themes;
    }

    /** @return array<string, string> */
    private function origins(): array
    {
        return [self::ORIGIN => asset($this->publicPath).'/'];
    }

    /**
     * @param  Collection<string, InstalledModule>  $installed
     * @return array<string, array{title: string, configVersion?: int}>
     */
    private static function manifest(Collection $installed): array
    {
        return $installed
            ->mapWithKeys(fn (InstalledModule $m) => [(string) $m->integrity => [
                'title' => $m->title,
                ...($m->config_version === null ? [] : ['configVersion' => $m->config_version]),
                // MODULE-032: the declarations taken at install from the element manifest's
                // verified bytes. The viewer applies a theme value only to a token listed here.
                ...($m->tokens === null ? [] : ['tokens' => $m->tokens]),
            ]])
            ->all();
    }

    /**
     * One entry, its module resolved to {origin, path, integrity}, with the §11 container keys.
     *
     * @param  array<string, mixed>  $widget
     * @param  Collection<string, InstalledModule>  $installed
     * @return array<string, mixed>
     */
    private static function entry(array $widget, Collection $installed, bool $compareConfigVersion): array
    {
        $module = $installed->get($widget['module'])
            ?? throw new ModuleNotInstalled($widget['module'], $widget['widgetId']);

        if (! self::isDerivedServedPath($module)) {
            throw ModuleNotInstalled::withoutServedPath($widget['module'], $widget['widgetId']);
        }

        // MIGRATE-035. A null installed number means the module was installed without a
        // form schema, which FORM-001 permits: that absence is legitimate, not unchecked,
        // and there is nothing to compare against. Compared strictly, so "1" is not 1.
        $declared = $widget['configVersion'] ?? null;
        if ($compareConfigVersion && $module->config_version !== null && $declared !== $module->config_version) {
            throw new ConfigVersionMismatch($widget['widgetId'], $widget['module'], $declared, $module->config_version);
        }

        $entry = [
            'widgetId' => $widget['widgetId'],
            'module' => [
                'origin' => self::ORIGIN,
                'path' => './'.$module->served_path,
                'integrity' => (string) $module->integrity,
            ],
            'config' => $widget['config'],
            'configVersion' => $widget['configVersion'],
        ];

        // array_key_exists, not isset (which drops a present null) and not `??`
        // (which would invent a key). The value is untouched: the cast already
        // holds a JSON object as a stdClass and an array as a list.
        foreach ([...self::CONTAINER_KEYS, 'tokens'] as $key) {
            if (array_key_exists($key, $widget)) {
                $entry[$key] = $widget[$key];
            }
        }

        return $entry;
    }
}
