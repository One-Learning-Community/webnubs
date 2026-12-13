<?php

namespace App\Http\Controllers;

use App\Grout\Csp\CspNonce;
use App\Grout\State\AdapterConfiguration;
use App\Grout\Viewer\HostAsset;
use App\Grout\Viewer\ImportMap;
use App\Grout\Viewer\Isolation;
use App\Grout\Viewer\ViewerConfiguration;
use App\Http\Middleware\GroutFrameContentSecurityPolicy;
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

    public function show(
        ContentInstance $content,
        Request $request,
        ViewerConfiguration $viewer,
        AdapterConfiguration $persistence,
        ImportMap $importMap,
        CspNonce $nonce,
        HostAsset $assets,
    ): View {
        // Frame mode: this page is grout-embed.js's first customer, configured from inert JSON as a
        // third party's page would be. It runs no viewer and carries no import map.
        if (Isolation::current() === Isolation::Frame) {
            $embedUrl = $importMap->runtimeAsset('grout-embed.js');

            return view('content.show-framed', [
                'content' => $content,
                // One entry, so grout-embed.js is integrity-checked like every other module the
                // host serves (INTEGRITY-004); embed-page.js imports the bare specifier.
                'embedMap' => [
                    'imports' => ['grout-embed' => $embedUrl],
                    'integrity' => array_filter([$embedUrl => $importMap->runtimeAssetIntegrity('grout-embed.js')]),
                ],
                'embed' => [
                    'embedUrl' => $embedUrl,
                    'frameUrl' => route('content.frame', $content),
                    'title' => $content->title,
                    'hostOrigin' => GroutFrameContentSecurityPolicy::hostOrigin(),
                    'contentInstanceId' => $content->public_id,
                    'persistence' => $persistence->for($request, $content),
                ],
                'nonce' => $nonce->value(),
                'embedPageUrl' => $assets->url('embed-page.js'),
                'embedPageIntegrity' => $assets->integrity('embed-page.js'),
                'authorLinks' => $this->authorLinks($content),
                'composeUrl' => config('grout.authoring.enabled') === true ? route('author.compose', $content) : null,
            ]);
        }

        return view('content.show', [
            'content' => $content,
            'viewer' => [...$viewer->for($content), 'persistence' => $persistence->for($request, $content)],
            'importMap' => $importMap->toArray(),
            'nonce' => $nonce->value(),
            'bootUrl' => $assets->url('boot.js'),
            'bootIntegrity' => $assets->integrity('boot.js'),
            'authorLinks' => $this->authorLinks($content),
            // The composition page (quick task 260928-g4h), linked only where authoring is on.
            'composeUrl' => config('grout.authoring.enabled') === true ? route('author.compose', $content) : null,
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
