<?php

namespace WebNubs\Laravel\Delivery\Page;

use Illuminate\Support\Collection;
use InvalidArgumentException;
use WebNubs\Laravel\Delivery\Content\PublishedContent;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * Builds the three things `createViewer` takes besides a root element, from published content.
 *
 *  - origins   NAME -> base URL. Content names an origin, never carries one (INTEGRITY-009/-010),
 *              so a mirror is VERIFIABLE by hash rather than TRUSTED by location.
 *  - manifest  keyed by digest. The viewer digests what it fetched and only imports a digest it
 *              finds here, i.e. one that was installed. Each entry is `{title}`, plus
 *              `configVersion` when the module was installed with a form schema, and `tokens`
 *              when its element manifest declares any.
 *  - tokens    the host's themes (HostThemes), keyed by digest like the manifest.
 *  - content   the envelope, each widget's module resolved from its logical path to
 *              `{origin, path, integrity}`, `path` being the content-addressed served path.
 *
 * A container entry also carries the four keys of 02-content-envelope.md §11 (`slots`,
 * `aggregationPolicy`, `unattemptedChildPolicy`, `gates`), copied per key and verbatim only when
 * the entry has it. They are deliberately not checked here: the viewer refuses a bad container at
 * its own place and renders the rest.
 *
 * MIGRATE-035 IS checked here, because the viewer accepts `configVersion` in its manifest and
 * never compares it. An entry whose `configVersion` is not identical to its module's installed
 * form schema's makes the content invalid (ConfigVersionMismatch), container children included.
 * Nothing on this path migrates (MIGRATE-034).
 *
 * Only `webnubs_installed_modules` columns are read, never a module's authoring files, so nothing
 * authoring-only can reach a learner page (MIGRATE-011).
 */
final readonly class ViewerInputs
{
    private const ORIGIN = 'primary';

    /** §11's container keys, in the order they are emitted after `configVersion`. */
    private const CONTAINER_KEYS = ['slots', 'aggregationPolicy', 'unattemptedChildPolicy', 'gates'];

    public function __construct(private AssetsUrl $assets, private HostThemes $themes) {}

    /**
     * @return array{origins: array<string, string>, manifest: array<string, array<string, mixed>>, tokens: object, content: array<string, mixed>}
     *
     * @throws ModuleNotInstalled
     * @throws ConfigVersionMismatch
     */
    public function forContent(PublishedContent $content): array
    {
        $schemaVersion = $content->envelope->schemaVersion ?? null;
        if (! is_int($schemaVersion)) {
            throw new InvalidArgumentException("Content \"{$content->id}\" has no integer schemaVersion.");
        }

        return $this->forEntries($content->id, $schemaVersion, $content->widgets(), true);
    }

    /**
     * @param  list<array<string, mixed>>  $entries
     * @param  list<string>  $exempt  widgetIds the MIGRATE-035 comparison skips (a preview of an entry being migrated)
     * @return array{origins: array<string, string>, manifest: array<string, array<string, mixed>>, tokens: object, content: array<string, mixed>}
     *
     * @throws ModuleNotInstalled
     * @throws ConfigVersionMismatch
     */
    public function forEntries(string $contentId, int $schemaVersion, array $entries, bool $compareConfigVersion, array $exempt = []): array
    {
        $installed = InstalledModule::all()->keyBy('path');

        $widgets = [];
        foreach ($entries as $entry) {
            $compare = $compareConfigVersion && ! in_array($entry['widgetId'] ?? null, $exempt, true);
            $widgets[] = self::entry($entry, $installed, $compare);
        }

        return [
            'origins' => [self::ORIGIN => $this->assets->to('')],
            'manifest' => self::manifest($installed),
            'tokens' => $this->themes->for($installed),
            'content' => [
                'schemaVersion' => $schemaVersion,
                'contentInstanceId' => $contentId,
                'widgets' => $widgets,
            ],
        ];
    }

    /**
     * A served path is emitted only when it is exactly `dirname(path)/<16 lowercase hex>/basename(path)`.
     * It comes from the database, so it is checked rather than trusted, and the logical path stays
     * the identity: a served path that is not derived from it is never a URL.
     */
    private static function isDerivedServedPath(InstalledModule $module): bool
    {
        if (! is_string($module->served_path)) {
            return false;
        }

        $pattern = '#^'.preg_quote(dirname($module->path), '#').'/[0-9a-f]{16}/'.preg_quote(basename($module->path), '#').'$#D';

        return preg_match($pattern, $module->served_path) === 1;
    }

    /**
     * @param  Collection<string, InstalledModule>  $installed
     * @return array<string, array<string, mixed>>
     */
    private static function manifest(Collection $installed): array
    {
        return $installed
            ->mapWithKeys(fn (InstalledModule $m) => [(string) $m->integrity => [
                'title' => $m->title,
                ...($m->config_version === null ? [] : ['configVersion' => $m->config_version]),
                // MODULE-032: the declarations taken at install from the element manifest's verified
                // bytes. The viewer applies a theme value only to a token listed here.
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
        $widgetId = is_string($widget['widgetId'] ?? null) ? $widget['widgetId'] : json_encode($widget['widgetId'] ?? null);
        $path = is_string($widget['module'] ?? null) ? $widget['module'] : null;

        $module = $path === null ? null : $installed->get($path);
        if ($module === null) {
            throw new ModuleNotInstalled($path ?? (string) json_encode($widget['module'] ?? null), $widgetId);
        }
        if (! self::isDerivedServedPath($module)) {
            throw ModuleNotInstalled::withoutServedPath($path, $widgetId);
        }

        // MIGRATE-035. A null installed number means the module was installed without a form
        // schema, which FORM-001 permits: that absence is legitimate, and there is nothing to
        // compare against. Compared strictly, so "1" is not 1.
        $declared = $widget['configVersion'] ?? null;
        if ($compareConfigVersion && $module->config_version !== null && $declared !== $module->config_version) {
            throw new ConfigVersionMismatch($widgetId, $path, $declared, $module->config_version);
        }

        $entry = [
            'widgetId' => $widget['widgetId'] ?? null,
            'module' => [
                'origin' => self::ORIGIN,
                'path' => './'.$module->served_path,
                'integrity' => (string) $module->integrity,
            ],
            'config' => $widget['config'] ?? null,
            'configVersion' => $declared,
        ];

        // array_key_exists, not isset (which drops a present null) and not `??` (which would
        // invent a key). The value is untouched: it is whatever the object-mode decoder made.
        foreach ([...self::CONTAINER_KEYS, 'tokens'] as $key) {
            if (array_key_exists($key, $widget)) {
                $entry[$key] = $widget[$key];
            }
        }

        return $entry;
    }
}
