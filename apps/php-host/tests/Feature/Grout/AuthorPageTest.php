<?php

namespace Tests\Feature\Grout;

use App\Models\ContentInstance;
use App\Models\WidgetTheme;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Tests\Feature\Grout\Concerns\AuthorsContent;
use Tests\TestCase;
use WebNubs\Laravel\Delivery\Content\ModuleReferences;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;
use WebNubs\Laravel\Registry\Models\InstalledModuleFile;

/**
 * The author page (nested containers, part 2): one @webnubs/editor on a whole content instance,
 * the authoring files its widget types point at (D-06), and the gate over all of it (D-10).
 */
class AuthorPageTest extends TestCase
{
    use AuthorsContent;
    use RefreshDatabase;

    private const MCQ_PAGE = '/author/content/photosynthesis-demo';

    private const MCQ = 'widgets/webnubs-widget-mcq.js';

    protected function setUp(): void
    {
        parent::setUp();

        $this->setUpAuthoring();
        $this->authorWorld();
    }

    protected function tearDown(): void
    {
        $this->tearDownAuthoring();

        parent::tearDown();
    }

    // D-10 ------------------------------------------------------------------------------------

    #[Test]
    public function with_authoring_off_every_author_route_is_not_found_and_no_page_links_one(): void
    {
        $fileUrl = $this->widgetOnPage(self::MCQ)->files->formSchema;
        $before = self::rawWidgets('photosynthesis-demo');

        config(['grout.authoring.enabled' => false]);

        $this->get(self::MCQ_PAGE)->assertNotFound();
        $this->putRaw(self::MCQ_PAGE, '{"content":{"widgets":[]}}')->assertNotFound();
        $this->get($fileUrl)->assertNotFound();
        $this->assertSame($before, self::rawWidgets('photosynthesis-demo'));

        $this->assertStringNotContainsString('/author/', $this->get('/content/photosynthesis-demo')->assertOk()->getContent());

        // Only a strict true enables it.
        config(['grout.authoring.enabled' => 'true']);
        $this->get(self::MCQ_PAGE)->assertNotFound();
    }

    #[Test]
    public function content_pages_link_their_author_page_only_when_authoring_is_enabled(): void
    {
        $html = $this->get('/content/estimation-demo')->assertOk()->getContent();
        $this->assertStringContainsString('<nav aria-label="Author this content">', $html);
        $this->assertStringContainsString('href="'.url('/author/content/estimation-demo').'">Edit this content (unauthenticated, local)', $html);

        config(['grout.authoring.enabled' => false]);
        $html = $this->get('/content/estimation-demo')->assertOk()->getContent();
        $this->assertStringNotContainsString('/author/', $html);
        $this->assertStringNotContainsString('Author this content', $html);
    }

    // T2 (D-05) ------------------------------------------------------------------------------

    #[Test]
    public function the_page_is_served_under_the_render_pages_own_csp_with_one_module_script_from_the_studio_build(): void
    {
        $page = $this->get(self::MCQ_PAGE)->assertOk();
        $content = $this->get('/content/photosynthesis-demo')->assertOk();

        $pageCsp = $page->headers->get('Content-Security-Policy');
        $contentCsp = $content->headers->get('Content-Security-Policy');
        $this->assertNotNull($pageCsp);
        $blank = fn (string $csp) => preg_replace("/'nonce-[^']+'/", "'nonce-X'", $csp);
        $this->assertSame($blank($contentCsp), $blank($pageCsp));

        $scriptSrc = collect(explode(';', $pageCsp))->first(fn ($d) => str_starts_with(trim($d), 'script-src'));
        $this->assertStringNotContainsString('unsafe-eval', $scriptSrc);
        $this->assertStringNotContainsString('unsafe-inline', $scriptSrc);

        $html = $page->getContent();
        preg_match("/'nonce-([^']+)'/", $pageCsp, $nonce);
        preg_match('/<script type="importmap" nonce="([^"]+)">/', $html, $mapNonce);
        $this->assertSame($nonce[1], $mapNonce[1] ?? null, 'the import map carries the header nonce');

        preg_match_all('/<script\b([^>]*)>/', $html, $scripts);
        $modules = array_values(array_filter($scripts[1], fn ($a) => str_contains($a, 'type="module"')));
        $this->assertCount(1, $modules);
        $this->assertSame(1, preg_match('#src="([^"]+)"#', $modules[0], $src));
        $this->assertSame(asset('grout/studio/'.self::STUDIO_BUILD.'/studio.js'), $src[1]);

        foreach ($scripts[1] as $attributes) {
            $this->assertTrue(
                str_contains($attributes, 'type="module"') || str_contains($attributes, 'type="application/json"')
                    || (str_contains($attributes, 'type="importmap"') && str_contains($attributes, 'nonce="')),
                "unexpected script: <script{$attributes}>",
            );
        }

        preg_match_all('/<link\b[^>]*rel="stylesheet"[^>]*>/', $html, $links);
        $this->assertCount(1, $links[0]);
        $this->assertStringContainsString('href="'.asset('grout/studio/'.self::STUDIO_BUILD.'/studio.css').'"', $links[0][0]);

        $text = preg_replace('/\s+/', ' ', strip_tags($html));
        $this->assertStringContainsString('unauthenticated local authoring surface', $text);
        $this->assertStringContainsString('This host has no media library', $text);
    }

    #[Test]
    public function the_studio_script_and_stylesheet_carry_their_integrity(): void
    {
        $html = $this->get(self::MCQ_PAGE)->assertOk()->getContent();
        $dir = "{$this->authorBase}/public/studio/".self::STUDIO_BUILD;
        $sri = fn (string $file) => 'sha384-'.base64_encode(hash_file('sha384', $file, true));

        $this->assertStringContainsString('src="'.asset('grout/studio/'.self::STUDIO_BUILD.'/studio.js').'" integrity="'.$sri("{$dir}/studio.js").'"', $html);
        $this->assertStringContainsString('href="'.asset('grout/studio/'.self::STUDIO_BUILD.'/studio.css').'" integrity="'.$sri("{$dir}/studio.css").'"', $html);
    }

    #[Test]
    public function the_import_map_is_the_render_paths_own(): void
    {
        $map = fn (string $html) => (preg_match('/<script type="importmap" nonce="[^"]+">(.*?)<\/script>/s', $html, $m) === 1)
            ? json_decode($m[1], true, flags: JSON_THROW_ON_ERROR) : null;

        $this->assertSame(
            $map($this->get('/content/photosynthesis-demo')->getContent()),
            $map($this->get(self::MCQ_PAGE)->getContent()),
        );
    }

    // The data block --------------------------------------------------------------------------

    #[Test]
    public function the_page_offers_this_hosts_placeholder_image_only_where_its_address_is_https(): void
    {
        // An image address must be https (FORM-024), so over http there is nothing to offer.
        $this->assertNull($this->authorData($this->get('/author/content/unit-review')->assertOk()->getContent())->placeholder);

        $secure = $this->authorData($this->get('https://localhost/author/content/unit-review')->assertOk()->getContent());
        $this->assertEquals((object) [
            'url' => 'https://localhost/placeholder',
            'maxSide' => 4000,
            // The one recording this host has: its own demo clip, for an audio field.
            'recording' => 'https://localhost/demo-media/three-notes.wav',
            // The one video this host has, with the caption files made for it, for a video field.
            'video' => 'https://localhost/demo-media/counting.mp4',
            'captions' => (object) [
                'en' => 'https://localhost/demo-media/counting.en.vtt',
                'es' => 'https://localhost/demo-media/counting.es.vtt',
            ],
        ], $secure->placeholder);
    }

    #[Test]
    public function the_data_block_carries_the_whole_authoring_copy_the_widget_types_the_preview_and_the_urls(): void
    {
        $data = $this->authorData($this->get('/author/content/unit-review')->assertOk()->getContent());

        $this->assertSame(['title', 'content', 'widgetTypes', 'widgets', 'preview', 'locale', 'save', 'publish', 'discard', 'hasDraft', 'contentUrl', 'placeholder'], array_keys(get_object_vars($data)));
        $this->assertSame('Unit review', $data->title);
        $this->assertSame(['widgets'], array_keys(get_object_vars($data->content)));
        // The stored entries, each module stored as a bare path pinned to the installed version's {url, integrity}.
        $references = app(ModuleReferences::class);
        $expected = array_map(function (array $entry) use ($references) {
            $entry['module'] = $references->for(InstalledModule::current()->where('path', $entry['module'])->sole());

            return $entry;
        }, ContentInstance::where('public_id', 'unit-review')->sole()->widgets);
        $this->assertSame(
            json_encode($expected, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
            json_encode($data->content->widgets, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
        );
        $this->assertSame('en', $data->locale);
        $this->assertEquals((object) ['url' => url('/author/content/unit-review'), 'csrfToken' => session()->token()], $data->save);
        $this->assertEquals((object) ['url' => url('/author/content/unit-review/publish')], $data->publish);
        $this->assertEquals((object) ['url' => url('/author/content/unit-review/discard')], $data->discard);
        $this->assertFalse($data->hasDraft);
        foreach ($data->widgetTypes as $type) {
            $this->assertObjectHasProperty($type->module, $data->widgets);
        }
        $this->assertSame(url('/content/unit-review'), $data->contentUrl);
    }

    #[Test]
    public function widget_types_are_every_installed_widget_with_a_form_schema_by_url_name_package_and_container(): void
    {
        $data = $this->authorData($this->get(self::MCQ_PAGE)->assertOk()->getContent());
        $references = app(ModuleReferences::class);

        $byPackage = [];
        foreach ($data->widgetTypes as $type) {
            $this->assertSame(['module', 'name', 'package', 'container'], array_keys(get_object_vars($type)));
            $byPackage[$type->package] = $type;
        }
        // The two attached distributions; the rest are fixtures recorded without files, which have nothing to edit.
        $this->assertCount(2, $byPackage);
        $this->assertArrayNotHasKey('test-webnubs-estimate', $byPackage, 'no form schema, no editor (FORM-001)');
        $this->assertSame($references->for($this->modules[self::MCQ])['url'], $byPackage['test-webnubs-widget-mcq']->module);
        $this->assertSame('Multiple choice', $byPackage['test-webnubs-widget-mcq']->name);
        $this->assertFalse($byPackage['test-webnubs-widget-mcq']->container);
        $this->assertTrue($byPackage['test-webnubs-widget-container']->container, 'its form schema has a slot field');
    }

    #[Test]
    public function a_stored_reference_reaches_the_editor_exactly_as_stored(): void
    {
        $content = ContentInstance::where('public_id', 'photosynthesis-demo')->sole();
        $widgets = $content->widgets;
        $stored = app(ModuleReferences::class)->for($this->modules[self::MCQ]);
        $widgets[0]['module'] = (object) $stored;
        $content->widgets = $widgets;
        $content->save();

        $module = $this->authorData($this->get(self::MCQ_PAGE)->assertOk()->getContent())->content->widgets[0]->module;

        // INTEGRITY-014's SRI spelling, untouched; the editor's preview converts it for the viewer.
        $this->assertEquals((object) $stored, $module);
    }

    #[Test]
    public function an_empty_config_stays_an_object_in_the_data_block(): void
    {
        $content = ContentInstance::where('public_id', 'photosynthesis-demo')->sole();
        $widgets = $content->widgets;
        $widgets[0]['config'] = new \stdClass;
        $content->widgets = $widgets;
        $content->save();

        $html = $this->get(self::MCQ_PAGE)->assertOk()->getContent();
        preg_match('/<script type="application\/json" id="grout-author-data">(.*?)<\/script>/s', $html, $m);

        $this->assertStringContainsString('"config":{}', $m[1]);
        $this->assertInstanceOf(\stdClass::class, $this->authorData($html)->content->widgets[0]->config);
    }

    #[Test]
    public function the_draft_and_its_metadata_are_what_the_page_edits(): void
    {
        $content = ContentInstance::where('public_id', 'photosynthesis-demo')->sole();
        $draft = $content->widgets;
        $draft[0]['widgetId'] = 'in-the-draft';
        $content->writeDraft($draft, (object) ['assets' => []]);
        $content->save();

        $data = $this->authorData($this->get(self::MCQ_PAGE)->assertOk()->getContent());

        $this->assertSame('in-the-draft', $data->content->widgets[0]->widgetId);
        $this->assertEquals((object) ['assets' => []], $data->content->metadata);
        $this->assertStringContainsString('unpublished changes', $this->get(self::MCQ_PAGE)->getContent());
        $this->assertTrue($data->hasDraft);
        $this->assertEquals((object) ['url' => url('/author/content/photosynthesis-demo/discard')], $data->discard);
    }

    #[Test]
    public function content_never_published_offers_no_discard_since_there_is_nothing_to_go_back_to(): void
    {
        // Discarding its draft would leave content with no widgets and nothing on the page to add one.
        $content = ContentInstance::create(['public_id' => 'never-published', 'title' => 'New', 'schema_version' => 1, 'widgets' => []]);
        $content->writeDraft(ContentInstance::where('public_id', 'photosynthesis-demo')->sole()->widgets);
        $content->save();

        $data = $this->authorData($this->get('/author/content/never-published')->assertOk()->getContent());

        $this->assertTrue($data->hasDraft);
        $this->assertNull($data->discard);
    }

    #[Test]
    public function the_preview_covers_every_current_module_so_an_added_type_previews(): void
    {
        $data = $this->authorData($this->get(self::MCQ_PAGE)->assertOk()->getContent());

        $this->assertSame(['origins', 'manifest', 'tokens', 'contentInstanceId'], array_keys(get_object_vars($data->preview)));
        $this->assertSame('photosynthesis-demo', $data->preview->contentInstanceId);
        foreach (InstalledModule::current()->get() as $module) {
            $this->assertObjectHasProperty((string) $module->integrity, $data->preview->manifest, $module->path);
        }
    }

    #[Test]
    public function an_authored_script_close_never_appears_raw(): void
    {
        $content = ContentInstance::where('public_id', 'photosynthesis-demo')->sole();
        $widgets = $content->widgets;
        $widgets[0]['config']->stem = 'x</script><script>alert(1)</script>';
        $content->widgets = $widgets;
        $content->save();

        $html = $this->get(self::MCQ_PAGE)->assertOk()->getContent();

        $this->assertStringNotContainsString('</script><script>alert(1)', $html);
        $this->assertSame('x</script><script>alert(1)</script>', $this->authorData($html)->content->widgets[0]->config->stem);
    }

    #[Test]
    public function the_page_language_is_the_locale_the_catalog_is_resolved_for(): void
    {
        $html = $this->get(self::MCQ_PAGE)->assertOk()->getContent();
        preg_match('/<html lang="([^"]+)">/', $html, $lang);

        $this->assertSame($this->authorData($html)->locale, $lang[1] ?? null);
        $this->assertSame('en', $lang[1]);
        preg_match('/<html lang="([^"]+)">/', $this->get('/content/photosynthesis-demo')->getContent(), $contentLang);
        $this->assertSame('en', $contentLang[1]);
    }

    #[Test]
    public function with_no_studio_build_the_page_names_the_command(): void
    {
        $this->app->instance('grout.studio.builds', $this->studioBuilds('absent.json'));

        $response = $this->get(self::MCQ_PAGE)->assertStatus(503);

        $this->assertStringStartsWith('text/plain', $response->headers->get('Content-Type'));
        $this->assertStringContainsString('php artisan grout:studio', $response->getContent());
    }

    // The widget types (D-06) ----------------------------------------------------------------

    #[Test]
    public function an_entry_pinned_by_hash_loads_the_version_it_names_even_after_an_update(): void
    {
        $mcq = $this->modules[self::MCQ];
        $reference = app(ModuleReferences::class)->for($mcq);

        // An update arrives: a newer version of the same widget becomes current.
        $mcq->update(['is_current' => false]);
        $hex = hash('sha256', 'updated bytes');
        InstalledModule::create([
            'path' => $mcq->path, 'name' => $mcq->name, 'disk' => $mcq->disk, 'externals' => [],
            'served_path' => Installer::servedPath($mcq->path, $hex), 'integrity' => 'sha256-'.$hex,
            'title' => $mcq->title, 'config_version' => 1,
        ]);

        $content = ContentInstance::where('public_id', 'photosynthesis-demo')->sole();
        $widgets = $content->widgets;
        $widgets[0]['module'] = (object) $reference;
        $content->widgets = $widgets;
        $content->save();

        $type = $this->widgetOnPage($reference['url']);

        $this->assertSame($reference['integrity'], $type->module->reference->integrity);
        $this->assertStringContainsString("/author/files/{$mcq->id}/", $type->files->formSchema, 'the old version\'s own form schema, not the newer one\'s');
    }

    #[Test]
    public function a_widget_type_carries_its_tokens_and_the_hosts_theme(): void
    {
        $this->assertNull($this->widgetOnPage(self::MCQ)->tokens, 'no declared tokens, no Theme section');

        $declared = [['name' => '--wn-accent', 'syntax' => '<color>', 'default' => '#154a9e', 'description' => 'Accent.']];
        InstalledModule::where('path', self::MCQ)->update(['tokens' => json_encode($declared)]);
        WidgetTheme::create(['path' => self::MCQ, 'values' => ['--wn-accent' => '#aa0000'], 'author_theming' => false]);

        $tokens = $this->widgetOnPage(self::MCQ)->tokens;
        $this->assertSame(['declarations', 'values', 'host', 'authorTheming', 'group'], array_keys(get_object_vars($tokens)));
        $this->assertSame('--wn-accent', $tokens->declarations[0]->name);
        $this->assertEquals(new \stdClass, $tokens->values);
        $this->assertEquals((object) ['--wn-accent' => '#aa0000'], $tokens->host);
        $this->assertFalse($tokens->authorTheming);
        $this->assertFalse($tokens->group);
    }

    // T4 (D-06) ------------------------------------------------------------------------------

    #[Test]
    public function the_form_schema_and_catalog_are_served_as_installed_with_the_roles_headers(): void
    {
        $data = $this->widgetOnPage(self::MCQ);
        $workspace = config('grout.workspace');

        foreach ([
            [$data->files->formSchema, "{$workspace}/widgets/mcq/form-schema.json"],
            [$data->files->catalog, "{$workspace}/widgets/mcq/authoring/en.json"],
        ] as [$url, $source]) {
            $response = $this->get($url)->assertOk();

            $this->assertSame(file_get_contents($source), $response->getContent());
            $this->assertSame('application/json; charset=utf-8', $response->headers->get('Content-Type'));
            $this->assertSame('nosniff', $response->headers->get('X-Content-Type-Options'));
            $this->assertStringContainsString('max-age=31536000', $response->headers->get('Cache-Control'));
            $this->assertStringContainsString('immutable', $response->headers->get('Cache-Control'));
            $this->assertStringContainsString('private', $response->headers->get('Cache-Control'));
        }
    }

    #[Test]
    public function files_are_served_only_by_row_identity(): void
    {
        $mcq = $this->modules['widgets/webnubs-widget-mcq.js'];
        $formSchema = InstalledModuleFile::where('installed_module_id', $mcq->id)->where('role', 'form-schema')->sole();
        $hex = substr($formSchema->stored_path, 0, 16);

        foreach ([
            "/author/files/{$mcq->id}/form-schema/-/0000000000000000",          // a wrong digest
            "/author/files/{$mcq->id}/element-manifest/-/{$hex}",               // never served
            "/author/files/{$mcq->id}/module/-/{$hex}",                          // unknown role
            "/author/files/{$mcq->id}/catalog/fr/{$hex}",                        // no such row
            '/author/files/99999/form-schema/-/'.$hex,                           // no such module
            "/author/files/{$mcq->id}/form-schema/-/..%2F..%2F..%2F.env",        // traversal
            "/author/files/{$mcq->id}/form-schema/..%2F/{$hex}",
            "/author/files/{$mcq->id}/form-schema/-/".strtoupper($hex),
        ] as $url) {
            $this->get($url)->assertNotFound();
        }
    }

    #[Test]
    public function tampered_bytes_are_never_served(): void
    {
        $url = $this->widgetOnPage(self::MCQ)->files->formSchema;
        $row = InstalledModuleFile::where('installed_module_id', $this->modules['widgets/webnubs-widget-mcq.js']->id)->where('role', 'form-schema')->sole();
        file_put_contents(config('filesystems.disks.grout_authoring.root').'/'.$row->stored_path, '{"tampered":true}');

        $response = $this->get($url)->assertStatus(503);

        $this->assertStringStartsWith('text/plain', $response->headers->get('Content-Type'));
        $this->assertStringContainsString('does not match its install record', $response->getContent());
        $this->assertStringNotContainsString('tampered', $response->getContent());
        $this->assertStringNotContainsString(config('filesystems.disks.grout_authoring.root'), $response->getContent());
    }
}
