<?php

namespace WebNubs\Laravel\Authoring;

use InvalidArgumentException;
use LogicException;
use WebNubs\Laravel\Delivery\Content\ModuleReferences;
use WebNubs\Laravel\Delivery\Content\ModuleResolver;
use WebNubs\Laravel\Delivery\Content\PublishedContent;
use WebNubs\Laravel\Delivery\Page\ModuleNotInstalled;
use WebNubs\Laravel\Delivery\Page\ViewerInputs;
use WebNubs\Laravel\Registry\AuthoringFiles;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * Everything an app's editor page hands `<WebNubsEditor>`, as one array to print as JSON:
 *
 *  - content      `{widgets, metadata?}`, as stored but for each widget's address; `{widgets: []}` for
 *                 new content
 *  - widgetTypes  the widgets an author may add: current ones that have a form schema, by name
 *  - widgets      what the editor's `loadWidget(module)` answers, looked up by the module's URL:
 *                 every type above, and every installed version the content uses
 *  - preview      origins, manifest and themes, built by the learner page's own code
 *  - locale       the language the forms are labelled in, as a language tag (`pt-BR`, never `pt_BR`)
 *
 * An entry's widget is found by its hash, and the entry is handed over with the address that widget has
 * now, so content saved at one address opens and previews at another. A widget that is not installed is left out: the editor says
 * so on that widget, and the rest opens and previews.
 *
 * The widgets' files are fetched from the package's authoring route, so `webnubs.authoring.routes`
 * has to be on. This is for authoring only. The render path never constructs it (MIGRATE-011).
 */
final class EditorData
{
    public function __construct(
        private readonly ModuleReferences $references,
        private readonly ModuleResolver $modules,
        private readonly AuthoringFiles $files,
        private readonly WidgetName $names,
        private readonly ViewerInputs $viewer,
    ) {}

    /**
     * @param  string|object|null  $document  the stored document, as JSON text or decoded with objects kept as
     *                                        objects; null or '' for new content
     * @param  string|null  $id  the content's id, which the preview is mounted under
     * @param  string|null  $locale  null for the app's own
     * @param  list<string>  $except  package names of widgets authors may not add
     * @return array{content: array<string, mixed>, widgetTypes: list<array<string, mixed>>, widgets: object, preview: array<string, mixed>, locale: string}
     *
     * @throws InvalidArgumentException the document is not one
     * @throws LogicException the authoring-file route is off
     */
    public function for(string|object|null $document, ?string $id = null, ?string $locale = null, array $except = []): array
    {
        $id ??= 'preview';
        $locale = WidgetCatalog::languageTag($locale ?? app()->getLocale());
        $envelope = $document === null || $document === '' ? (object) ['widgets' => []] : PublishedContent::fromDocument($id, $document)->envelope;

        /** @var array<string, InstalledModule> $used by integrity */
        $used = [];
        /** @var array<string, InstalledModule> $stored by its current URL: the versions the content uses */
        $stored = [];
        $entries = [];
        $previewed = [];
        foreach ($envelope->widgets as $entry) {
            $module = is_object($entry) ? $this->modules->resolve($entry->module ?? null) : null;
            $reference = $module === null ? null : $this->reference($module);
            if ($reference === null) {
                $entries[] = $entry;

                continue;
            }
            // The hash stays and only the address changes. A module in the older form, a bare path, is
            // pinned here to the version it is about to be edited in.
            $entry = clone $entry;
            $entry->module = $reference;
            $entries[] = $entry;
            $previewed[] = get_object_vars($entry);
            $used[(string) $module->integrity] = $module;
            $stored[$reference['url']] = $module;
        }

        $types = [];
        $offered = [];
        foreach (InstalledModule::current()->whereNotNull('config_version')->whereNotIn('name', $except)->get() as $module) {
            $reference = $this->reference($module);
            if ($reference === null || $this->files->file($module, FileRole::FormSchema) === null) {
                continue;
            }
            $offered[$reference['url']] = $module;
            $types[] = [
                'module' => $reference['url'],
                'name' => $this->names->of($module, $locale),
                'package' => $module->name,
                'container' => self::holdsWidgets($module),
            ];
        }
        usort($types, fn (array $a, array $b) => strcasecmp($a['name'], $b['name']) ?: strcmp($a['module'], $b['module']));

        $preview = $this->preview($id, $previewed, array_diff(self::digestsOf($except), array_keys($used)));

        // What loadWidget may be asked for: each type, in the order listed, then what the content names.
        $asked = [...array_replace(array_flip(array_column($types, 'module')), $offered), ...$stored];
        $widgets = [];
        foreach ($asked as $url => $module) {
            $widget = $this->widget($module, $locale, $preview['tokens']->{(string) $module->integrity} ?? null);
            if ($widget !== null) {
                $widgets[$url] = $widget;
            }
        }

        return [
            'content' => ['widgets' => $entries, ...(property_exists($envelope, 'metadata') ? ['metadata' => $envelope->metadata] : [])],
            'widgetTypes' => $types,
            'widgets' => (object) $widgets,
            'preview' => $preview,
            'locale' => $locale,
        ];
    }

    /**
     * What the preview hands the viewer, covering every current widget, so one added in the editor
     * previews, and every older version the content uses. An entry's settings version is not
     * compared: the editor is where an entry is brought up to date.
     *
     * @param  list<array<string, mixed>>  $entries
     * @param  array<int, string>  $hidden  digests to leave out
     * @return array{origins: array<string, string>, manifest: object, tokens: object, contentInstanceId: string}
     */
    private function preview(string $id, array $entries, array $hidden): array
    {
        try {
            $inputs = $this->viewer->forEntries($id, 1, $entries, false);
        } catch (ModuleNotInstalled) { // installed, but with no address it can be served from
            $inputs = $this->viewer->forEntries($id, 1, [], false);
        }

        return [
            'origins' => $inputs['origins'],
            'manifest' => (object) array_diff_key($inputs['manifest'], array_flip($hidden)),
            'tokens' => (object) array_diff_key((array) $inputs['tokens'], array_flip($hidden)),
            'contentInstanceId' => $id,
        ];
    }

    /**
     * One widget as the editor's `loadWidget` answers it, or null for one with no form schema, which
     * has nothing to edit.
     *
     * @return array{module: array<string, mixed>, files: array<string, string|null>, tokens: array<string, mixed>|null}|null
     */
    private function widget(InstalledModule $module, string $locale, mixed $theme): ?array
    {
        $formSchema = $module->config_version === null ? null : $this->urlOf($module, FileRole::FormSchema);
        if ($formSchema === null) {
            return null;
        }
        $theme = (array) $theme;
        $declarations = $module->tokens ?? [];

        return [
            'module' => [
                'path' => $module->path,
                'configVersion' => $module->config_version,
                'customFieldTags' => $module->custom_field_tags ?? [],
                'reference' => $this->reference($module),
                // Names an entry pinned to a version that is not among the types.
                'name' => $this->names->of($module, $locale),
            ],
            'files' => [
                'formSchema' => $formSchema,
                'catalog' => $this->urlOf($module, FileRole::Catalog, $locale),
                'migrations' => $this->urlOf($module, FileRole::Migrations),
                'authoring' => $this->urlOf($module, FileRole::AuthoringModule),
            ],
            'tokens' => $declarations === [] ? null : [
                'declarations' => $declarations,
                'values' => (object) [],
                'host' => (object) ($theme['values'] ?? []),
                'authorTheming' => $theme['authorTheming'] ?? true,
                'group' => self::holdsWidgets($module),
            ],
        ];
    }

    private function urlOf(InstalledModule $module, FileRole $role, string $locale = ''): ?string
    {
        $file = $this->files->file($module, $role, $locale);

        return $file === null ? null : $this->files->url($file);
    }

    /** @return array{url: string, integrity: string}|null null for a module with no address to serve it from */
    private function reference(InstalledModule $module): ?array
    {
        try {
            return $this->references->for($module);
        } catch (InvalidArgumentException) {
            return null;
        }
    }

    /**
     * @param  list<string>  $names
     * @return list<string>
     */
    private static function digestsOf(array $names): array
    {
        return $names === [] ? [] : InstalledModule::query()->whereIn('name', $names)->get()->map(fn (InstalledModule $m) => (string) $m->integrity)->all();
    }

    /** Whether a widget holds others: its form schema has a slot field. */
    private static function holdsWidgets(InstalledModule $module): bool
    {
        return ($module->slot_fields ?? []) !== [];
    }
}
