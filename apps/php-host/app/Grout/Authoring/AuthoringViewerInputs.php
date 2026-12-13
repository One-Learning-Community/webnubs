<?php

namespace App\Grout\Authoring;

use App\Models\ContentInstance;
use App\Models\WidgetTheme;
use InvalidArgumentException;
use stdClass;
use WebNubs\Laravel\Delivery\Page\ModuleNotInstalled;
use WebNubs\Laravel\Delivery\Page\ViewerInputs;

/**
 * What the author and composition pages hand the runtime viewer, built from the package's
 * ViewerInputs over the AUTHORING copy of a content instance (the composition draft when one
 * exists, ContentInstance::authoringWidgets). The learner page reads the published copy, through
 * the package; nothing here feeds it.
 *
 * previewFor() is the author page's preview of one entry: the same resolution, origins and
 * manifest as the render path, the edited entry exempt from the MIGRATE-035 comparison (the
 * author page is where an entry at another configVersion is opened and migrated, MIGRATE-033,
 * MIGRATE-045), and a container's children after it, compared as the render path compares them.
 *
 * draftFor() is what the composition page's Publish asks each widget about (LIFECYCLE-031): every
 * entry of the authoring copy without the MIGRATE-035 comparison (the server's own Publish check
 * refuses a stale configVersion). An entry whose module cannot be resolved is carried in
 * `unresolved` with the reason, and the page refuses it by widgetId: it cannot be asked.
 */
final readonly class AuthoringViewerInputs
{
    public function __construct(private ViewerInputs $inputs) {}

    /**
     * @return array{origins: array<string, string>, manifest: array<string, array<string, mixed>>, tokens: object, content: array<string, mixed>}
     */
    public function previewFor(ContentInstance $content, string $widgetId): array
    {
        $widgets = $content->authoringWidgets();
        $edited = null;
        foreach ($widgets as $widget) {
            if (($widget['widgetId'] ?? null) === $widgetId) {
                $edited = $widget;
                break;
            }
        }
        if ($edited === null) {
            throw new InvalidArgumentException("Content \"{$content->public_id}\" has no widget \"{$widgetId}\".");
        }

        $children = [];
        if (array_key_exists('slots', $edited) && is_array($edited['slots']) && array_is_list($edited['slots'])) {
            foreach ($edited['slots'] as $slot) {
                if ($slot instanceof stdClass && is_string($slot->childWidgetId ?? null)) {
                    $children[$slot->childWidgetId] = true;
                }
            }
        }

        $previewed = [$edited];
        foreach ($widgets as $widget) {
            if (is_string($widget['widgetId'] ?? null) && $widget['widgetId'] !== $widgetId && isset($children[$widget['widgetId']])) {
                $previewed[] = $widget;
            }
        }

        return $this->inputs->forEntries($content->public_id, $content->schema_version, $previewed, true, [$widgetId]);
    }

    /**
     * @return array{origins: array<string, string>, manifest: array<string, mixed>, content: array{widgets: list<array<string, mixed>>}, unresolved: list<array{widgetId: string, message: string}>}
     */
    public function draftFor(ContentInstance $content): array
    {
        $resolved = [];
        // An entry the viewer could not load is NAMED, not dropped: the page cannot ask a widget it
        // cannot load, and an entry it was never told about would publish unchecked.
        $unresolved = [];
        $base = null;
        foreach ($content->authoringWidgets() as $widget) {
            try {
                $one = $this->inputs->forEntries($content->public_id, $content->schema_version, [$widget], false);
            } catch (ModuleNotInstalled $e) {
                $unresolved[] = ['widgetId' => $e->widgetId, 'message' => $e->getMessage()];

                continue;
            }
            $base ??= $one;
            $resolved[] = $one['content']['widgets'][0];
        }
        $base ??= $this->inputs->forEntries($content->public_id, $content->schema_version, [], false);

        // Only the modules this draft uses: the page needs no record of anything else installed.
        $used = array_flip(array_map(fn (array $entry) => $entry['module']['integrity'], $resolved));

        return [
            'origins' => $base['origins'],
            'manifest' => array_intersect_key($base['manifest'], $used),
            'content' => ['widgets' => $resolved],
            'unresolved' => $unresolved,
        ];
    }

    /**
     * The host's theme for one widget by its logical path: its values and whether authors' values
     * are let through. No row: no values, and authors may theme it.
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
}
