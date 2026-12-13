<?php

namespace App\Http\Controllers;

use App\Models\ContentInstance;
use Illuminate\Contracts\View\View;
use Illuminate\Http\Request;
use WebNubs\Laravel\Registry\Models\InstalledModule;

class ContentController extends Controller
{
    public function index(): View
    {
        return view('content.index', [
            // Conformance content is never listed among real content, whatever the gate says.
            // Nor is content with nothing published yet: a composed instance, or a copy, reaches
            // the learner index when it is first published (quick task 260928-g4h, R15).
            'contents' => ContentInstance::where('conformance', false)->orderBy('title')->get()
                ->filter(fn (ContentInstance $content) => $content->widgets !== [])->values(),
        ]);
    }

    /**
     * The learner page. What it carries of the player (import map, boot script, the content's
     * data block and bearer token) is `<x-webnubs::player>`'s, in content.show: webnubs/laravel's
     * delivery. This controller adds only the page around it and the author links.
     */
    public function show(ContentInstance $content): View
    {
        return view('content.show', [
            'content' => $content,
            'authorLinks' => $this->authorLinks($content),
            // The composition page (quick task 260928-g4h), linked only where authoring is on.
            'composeUrl' => config('grout.authoring.enabled') === true ? route('author.compose', $content) : null,
        ]);
    }

    /**
     * Two contents as two placements on one page (local only; routes/web.php). The page the
     * browser tests use for "each placement keeps its own state".
     */
    public function pair(Request $request, ContentInstance $content, ContentInstance $other): View
    {
        // `?also=<id>` adds a third placement (local only, like the route): the two-placements browser
        // test uses it for a content whose module is not installed.
        $also = $request->query('also');

        return view('content.pair', [
            'first' => $content,
            'second' => $other,
            'also' => is_string($also) ? $also : null,
        ]);
    }

    /**
     * D-10: only where authoring is enabled, a link to each widget entry's author page whose
     * module was installed with a form schema. A read of `webnubs_installed_modules.config_version`
     * alone; the render path never touches `webnubs_installed_module_files` (MIGRATE-011). The entries
     * are the AUTHORING copy's (the composition draft when one exists), because that is what the
     * author page opens; the page's grout-data stays the published envelope.
     *
     * @return list<array{widgetId: string, url: string}>
     */
    private function authorLinks(ContentInstance $content): array
    {
        if (config('grout.authoring.enabled') !== true) {
            return [];
        }

        $widgets = $content->authoringWidgets();
        $editable = InstalledModule::query()
            ->whereIn('path', array_filter(array_column($widgets, 'module'), 'is_string'))
            ->whereNotNull('config_version')
            ->pluck('path')
            ->all();

        $links = [];
        foreach ($widgets as $widget) {
            if (is_string($widget['widgetId'] ?? null) && in_array($widget['module'] ?? null, $editable, true)) {
                $links[] = [
                    'widgetId' => $widget['widgetId'],
                    'url' => route('author.widget.show', ['content' => $content, 'widget' => $widget['widgetId']]),
                ];
            }
        }

        return $links;
    }
}
