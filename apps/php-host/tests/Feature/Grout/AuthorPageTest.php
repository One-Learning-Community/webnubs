<?php

namespace Tests\Feature\Grout;

use App\Grout\ContentInstanceResolver;
use App\Models\ContentInstance;
use App\Models\WidgetTheme;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Tests\Feature\Grout\Concerns\AuthorsContent;
use Tests\TestCase;
use WebNubs\Laravel\Delivery\Page\ViewerInputs;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Registry\Models\InstalledModule;
use WebNubs\Laravel\Registry\Models\InstalledModuleFile;

/**
 * The author page (D-05), its authoring files (D-06), its save as far as Task 1 carries it
 * (D-08, MIGRATE-037), and the gate over all three (D-10).
 */
class AuthorPageTest extends TestCase
{
    use AuthorsContent;
    use RefreshDatabase;

    private const MCQ_PAGE = '/author/content/photosynthesis-demo/widgets/photosynthesis-inputs';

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

    // T1 (D-10) ------------------------------------------------------------------------------

    #[Test]
    public function with_authoring_off_every_author_route_is_not_found_and_no_page_links_one(): void
    {
        $fileUrl = $this->authorData($this->get(self::MCQ_PAGE)->assertOk()->getContent())->files->formSchema;
        $before = self::rawWidgets('photosynthesis-demo');

        config(['grout.authoring.enabled' => false]);

        $this->get(self::MCQ_PAGE)->assertNotFound();
        $this->putRaw(self::MCQ_PAGE, '{"config":{},"configVersion":1}')->assertNotFound();
        $this->get($fileUrl)->assertNotFound();
        $this->assertSame($before, self::rawWidgets('photosynthesis-demo'));

        $this->assertStringNotContainsString('/author/', $this->get('/content/photosynthesis-demo')->assertOk()->getContent());

        // Only a strict true enables it.
        config(['grout.authoring.enabled' => 'true']);
        $this->get(self::MCQ_PAGE)->assertNotFound();
    }

    #[Test]
    public function authoring_defaults_on_only_when_the_environment_is_local(): void
    {
        $saved = [$_ENV, $_SERVER, getenv('APP_ENV'), getenv('GROUT_AUTHORING_ENABLED')];

        try {
            foreach (['local' => true, 'production' => false, 'testing' => false] as $environment => $expected) {
                unset($_ENV['GROUT_AUTHORING_ENABLED'], $_SERVER['GROUT_AUTHORING_ENABLED']);
                putenv('GROUT_AUTHORING_ENABLED');
                $_ENV['APP_ENV'] = $_SERVER['APP_ENV'] = $environment;
                putenv("APP_ENV={$environment}");

                $config = require config_path('grout.php');
                $this->assertSame($expected, $config['authoring']['enabled'], $environment);
            }

            $_ENV['GROUT_AUTHORING_ENABLED'] = $_SERVER['GROUT_AUTHORING_ENABLED'] = 'false';
            $_ENV['APP_ENV'] = $_SERVER['APP_ENV'] = 'local';
            $this->assertFalse((require config_path('grout.php'))['authoring']['enabled'], 'an explicit false wins');
        } finally {
            [$_ENV, $_SERVER] = $saved;
            putenv($saved[2] === false ? 'APP_ENV' : "APP_ENV={$saved[2]}");
            putenv($saved[3] === false ? 'GROUT_AUTHORING_ENABLED' : "GROUT_AUTHORING_ENABLED={$saved[3]}");
        }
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
        $this->assertStringContainsString('Asset picking is unavailable', $text);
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

    #[Test]
    public function an_entry_pinned_by_hash_opens_on_the_version_it_names_even_after_an_update(): void
    {
        $mcq = $this->modules['widgets/webnubs-widget-mcq.js'];
        $reference = app(\WebNubs\Laravel\Delivery\Content\ModuleReferences::class)->for($mcq);
        $content = ContentInstance::where('public_id', 'photosynthesis-demo')->firstOrFail();
        $widgets = $content->widgets;
        $widgets[0]['module'] = $reference;
        $content->update(['widgets' => $widgets]);

        // An update arrives: a newer version of the same widget becomes current.
        $mcq->update(['is_current' => false]);
        $hex = hash('sha256', 'updated bytes');
        InstalledModule::create([
            'path' => $mcq->path, 'name' => $mcq->name, 'disk' => $mcq->disk, 'externals' => [],
            'served_path' => \WebNubs\Laravel\Registry\Installer::servedPath($mcq->path, $hex), 'integrity' => 'sha256-'.$hex,
            'title' => $mcq->title, 'config_version' => 1,
        ]);

        $data = $this->authorData($this->get(self::MCQ_PAGE)->assertOk()->getContent());

        $this->assertSame($mcq->path, $data->module->path);
        $this->assertSame($reference['integrity'], $data->widget->module->integrity);
        $this->assertStringContainsString("/author/files/{$mcq->id}/", $data->files->formSchema, 'the old version\'s own form schema, not the newer one\'s');
    }

    // T3 (D-05) ------------------------------------------------------------------------------

    #[Test]
    public function the_data_block_carries_exactly_the_entry_the_module_the_files_and_the_save(): void
    {
        $data = $this->authorData($this->get(self::MCQ_PAGE)->assertOk()->getContent());
        $mcq = $this->modules['widgets/webnubs-widget-mcq.js'];

        $this->assertSame(['content', 'widget', 'module', 'files', 'locale', 'save', 'contentUrl', 'preview', 'tokens'], array_keys(get_object_vars($data)));

        $this->assertEquals((object) ['contentInstanceId' => 'photosynthesis-demo', 'title' => 'Photosynthesis check'], $data->content);

        $this->assertSame(['widgetId', 'module', 'config', 'configVersion'], array_keys(get_object_vars($data->widget)));
        $this->assertSame('photosynthesis-inputs', $data->widget->widgetId);
        $this->assertSame('widgets/webnubs-widget-mcq.js', $data->widget->module);
        $this->assertSame(1, $data->widget->configVersion);
        $this->assertSame(
            json_encode(self::mcqConfig(), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
            json_encode($data->widget->config, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
        );

        $this->assertEquals((object) ['path' => 'widgets/webnubs-widget-mcq.js', 'configVersion' => 1, 'customFieldTags' => []], $data->module);

        $row = fn (FileRole $role, string $locale = '') => InstalledModuleFile::where('installed_module_id', $mcq->id)
            ->where('role', $role->value)->where('locale', $locale)->sole();
        $hex = fn (InstalledModuleFile $f) => substr($f->stored_path, 0, 16);

        $this->assertSame(['formSchema', 'catalog', 'migrations'], array_keys(get_object_vars($data->files)));
        $this->assertSame(url("/author/files/{$mcq->id}/form-schema/-/".$hex($row(FileRole::FormSchema))), $data->files->formSchema);
        $this->assertSame(url("/author/files/{$mcq->id}/catalog/en/".$hex($row(FileRole::Catalog, 'en'))), $data->files->catalog);
        $this->assertNull($data->files->migrations);

        $this->assertSame('en', $data->locale);
        $this->assertEquals((object) ['url' => url(self::MCQ_PAGE), 'csrfToken' => session()->token()], $data->save);
        $this->assertSame(url('/content/photosynthesis-demo'), $data->contentUrl);
    }

    #[Test]
    public function an_empty_config_stays_an_object_in_the_data_block(): void
    {
        $html = $this->get(self::authorUrl('unit-review', 'unit-review-steps'))->assertOk()->getContent();
        preg_match('/<script type="application\/json" id="grout-author-data">(.*?)<\/script>/s', $html, $m);

        $this->assertStringContainsString('"config":{}', $m[1]);
        $this->assertInstanceOf(\stdClass::class, $this->authorData($html)->widget->config);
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
        $this->assertSame('x</script><script>alert(1)</script>', $this->authorData($html)->widget->config->stem);
    }

    // T4 (D-06) ------------------------------------------------------------------------------

    #[Test]
    public function the_form_schema_and_catalog_are_served_as_installed_with_the_roles_headers(): void
    {
        $data = $this->authorData($this->get(self::MCQ_PAGE)->getContent());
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
        $url = $this->authorData($this->get(self::MCQ_PAGE)->getContent())->files->formSchema;
        $row = InstalledModuleFile::where('installed_module_id', $this->modules['widgets/webnubs-widget-mcq.js']->id)->where('role', 'form-schema')->sole();
        file_put_contents(config('filesystems.disks.grout_authoring.root').'/'.$row->stored_path, '{"tampered":true}');

        $response = $this->get($url)->assertStatus(503);

        $this->assertStringStartsWith('text/plain', $response->headers->get('Content-Type'));
        $this->assertStringContainsString('does not match its install record', $response->getContent());
        $this->assertStringNotContainsString('tampered', $response->getContent());
        $this->assertStringNotContainsString(config('filesystems.disks.grout_authoring.root'), $response->getContent());
    }

    // T5 (D-08) ------------------------------------------------------------------------------

    #[Test]
    public function a_publish_writes_the_entry_and_the_content_page_renders_it(): void
    {
        $config = self::mcqConfig();
        $config->stem = 'Which gas? **edited** é';

        $this->putRaw(self::MCQ_PAGE, json_encode(['config' => $config, 'configVersion' => 1], JSON_UNESCAPED_UNICODE))
            ->assertOk()
            ->assertExactJson(['ok' => true]);

        $html = $this->get('/content/photosynthesis-demo')->assertOk()->getContent();
        preg_match('/<script type="application\/json" data-grout-data>(.*?)<\/script>/s', $html, $m);
        $entry = json_decode($m[1], false, 512, JSON_THROW_ON_ERROR)->content->widgets[0];
        $this->assertSame('Which gas? **edited** é', $entry->config->stem);
        $this->assertSame(1, $entry->configVersion);
    }

    // T6 (MIGRATE-037) -----------------------------------------------------------------------

    #[Test]
    public function a_config_version_other_than_the_installed_one_is_refused_and_writes_nothing(): void
    {
        $before = self::rawWidgets('photosynthesis-demo');

        $body = json_decode($this->putRaw(self::MCQ_PAGE, json_encode(['config' => self::mcqConfig(), 'configVersion' => 2]))
            ->assertOk()->getContent(), false, 512, JSON_THROW_ON_ERROR);

        $this->assertSame(['ok', 'reason', 'problems'], array_keys(get_object_vars($body)));
        $this->assertFalse($body->ok);
        $this->assertSame('config-version', $body->reason);
        $this->assertCount(1, $body->problems);
        $this->assertSame(['pointer', 'message'], array_keys(get_object_vars($body->problems[0])));
        $this->assertSame('', $body->problems[0]->pointer);
        $this->assertStringContainsString('2', $body->problems[0]->message);
        $this->assertStringContainsString('1', $body->problems[0]->message);
        $this->assertStringContainsString('MIGRATE-037', $body->problems[0]->message);
        $this->assertSame($before, self::rawWidgets('photosynthesis-demo'));
    }

    // T7 -------------------------------------------------------------------------------------

    #[Test]
    public function an_entry_with_no_editor_or_nothing_to_edit_is_not_found_and_writes_nothing(): void
    {
        $before = ContentInstance::query()->toBase()->pluck('widgets', 'public_id')->all();

        foreach ([
            self::authorUrl('estimation-demo', 'estimation-earth-circumference'), // webnubs-estimate: no form schema (FORM-001)
            self::authorUrl('photosynthesis-demo', 'no-such-widget'),
            self::authorUrl('photosynthesis-demo', 'estimation-seconds-per-day'),
            self::authorUrl('no-such-content', 'photosynthesis-inputs'),
        ] as $url) {
            $this->get($url)->assertNotFound();
            $this->putRaw($url, '{"config":{},"configVersion":1}')->assertNotFound();
        }

        $this->assertSame($before, ContentInstance::query()->toBase()->pluck('widgets', 'public_id')->all());
    }

    // T8 -------------------------------------------------------------------------------------

    #[Test]
    public function with_no_studio_build_the_page_names_the_command(): void
    {
        $this->app->instance('grout.studio.builds', $this->studioBuilds('absent.json'));

        $response = $this->get(self::MCQ_PAGE)->assertStatus(503);

        $this->assertStringStartsWith('text/plain', $response->headers->get('Content-Type'));
        $this->assertStringContainsString('php artisan grout:studio', $response->getContent());
    }

    // Task 3: the preview block, author links, one locale -----------------------------------

    #[Test]
    public function the_preview_block_is_the_render_paths_own_resolution_of_the_entry(): void
    {
        $data = $this->authorData($this->get(self::MCQ_PAGE)->assertOk()->getContent());
        $render = json_decode(json_encode(app(ViewerInputs::class)->forContent(ContentInstanceResolver::published(
            ContentInstance::where('public_id', 'photosynthesis-demo')->sole(),
        ))));

        $this->assertSame(['origins', 'manifest', 'tokens', 'content'], array_keys(get_object_vars($data->preview)));
        $this->assertEquals($render->origins, $data->preview->origins);
        $this->assertEquals($render->manifest, $data->preview->manifest);
        $this->assertEquals($render->content, $data->preview->content);
        $this->assertSame(['schemaVersion', 'contentInstanceId', 'widgets'], array_keys(get_object_vars($data->preview->content)));

        $entry = $data->preview->content->widgets[0];
        $mcq = $this->modules['widgets/webnubs-widget-mcq.js'];
        $this->assertSame('./'.$mcq->served_path, $entry->module->path);
        $this->assertSame((string) $mcq->integrity, $entry->module->integrity);
        $this->assertSame(1, $entry->configVersion);
    }

    #[Test]
    public function a_containers_preview_carries_its_children_in_content_order(): void
    {
        $data = $this->authorData($this->get(self::authorUrl('unit-review', 'unit-review-steps'))->assertOk()->getContent());
        $render = json_decode(json_encode(app(ViewerInputs::class)->forContent(ContentInstanceResolver::published(ContentInstance::where('public_id', 'unit-review')->sole()))));

        $this->assertSame(
            ['unit-review-steps', 'unit-review-oxygen', 'unit-review-hours-per-week', 'unit-review-reflection'],
            array_column($data->preview->content->widgets, 'widgetId'),
        );
        $this->assertEquals($render->content, $data->preview->content);
        $this->assertStringContainsString('"config":{}', json_encode($data->preview->content->widgets[0]));
    }

    #[Test]
    public function an_entry_at_another_config_version_still_opens_and_its_preview_carries_it(): void
    {
        $content = ContentInstance::where('public_id', 'photosynthesis-demo')->sole();
        $widgets = $content->widgets;
        $widgets[0]['configVersion'] = 2;
        $content->widgets = $widgets;
        $content->save();

        $this->get('/content/photosynthesis-demo')->assertOk()->assertSee('MIGRATE-035');
        $data = $this->authorData($this->get(self::MCQ_PAGE)->assertOk()->getContent());

        $this->assertSame(2, $data->widget->configVersion);
        $this->assertSame(2, $data->preview->content->widgets[0]->configVersion);
    }

    #[Test]
    public function a_child_at_another_config_version_is_refused_as_the_render_path_refuses_it(): void
    {
        $content = ContentInstance::where('public_id', 'unit-review')->sole();
        $widgets = $content->widgets;
        $widgets[1]['configVersion'] = 2;
        $content->widgets = $widgets;
        $content->save();

        $response = $this->get(self::authorUrl('unit-review', 'unit-review-steps'))->assertStatus(503);

        $this->assertStringContainsString('MIGRATE-035', $response->getContent());
        $this->assertStringContainsString('unit-review-oxygen', $response->getContent());
    }

    #[Test]
    public function content_pages_link_their_editable_widgets_only_when_authoring_is_enabled(): void
    {
        $html = $this->get('/content/estimation-demo')->assertOk()->getContent();

        $this->assertStringContainsString('<nav aria-label="Author this content">', $html);
        $this->assertStringContainsString('href="'.url(self::authorUrl('estimation-demo', 'estimation-seconds-per-day')).'"', $html);
        $this->assertStringContainsString('Edit estimation-seconds-per-day (unauthenticated, local)', $html);
        $this->assertStringNotContainsString('estimation-earth-circumference (unauthenticated', $html);
        $this->assertStringNotContainsString(self::authorUrl('estimation-demo', 'estimation-earth-circumference'), $html);

        config(['grout.authoring.enabled' => false]);
        $html = $this->get('/content/estimation-demo')->assertOk()->getContent();
        $this->assertStringNotContainsString('/author/', $html);
        $this->assertStringNotContainsString('Author this content', $html);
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
    public function the_data_block_carries_the_widgets_tokens_the_entrys_values_and_the_hosts_theme(): void
    {
        $declared = [['name' => '--wn-accent', 'syntax' => '<color>', 'default' => '#154a9e', 'description' => 'Accent.']];
        InstalledModule::where('path', 'widgets/webnubs-widget-mcq.js')->update(['tokens' => json_encode($declared)]);

        $data = $this->authorData($this->get(self::MCQ_PAGE)->assertOk()->getContent());
        $this->assertSame(['declarations', 'values', 'host', 'authorTheming', 'group'], array_keys(get_object_vars($data->tokens)));
        $this->assertSame('--wn-accent', $data->tokens->declarations[0]->name);
        $this->assertEquals(new \stdClass, $data->tokens->values);
        $this->assertEquals(new \stdClass, $data->tokens->host);
        $this->assertTrue($data->tokens->authorTheming);
        $this->assertFalse($data->tokens->group);

        WidgetTheme::create(['path' => 'widgets/webnubs-widget-mcq.js', 'values' => ['--wn-accent' => '#aa0000'], 'author_theming' => false]);
        $content = ContentInstance::where('public_id', 'photosynthesis-demo')->sole();
        $widgets = $content->widgets;
        $widgets[0]['tokens'] = (object) ['--wn-accent' => '#00aa00'];
        $content->widgets = $widgets;
        $content->save();

        $data = $this->authorData($this->get(self::MCQ_PAGE)->assertOk()->getContent());
        $this->assertEquals((object) ['--wn-accent' => '#00aa00'], $data->tokens->values);
        $this->assertEquals((object) ['--wn-accent' => '#aa0000'], $data->tokens->host);
        $this->assertFalse($data->tokens->authorTheming);
    }

    #[Test]
    public function a_container_entrys_theme_is_the_groups(): void
    {
        $data = $this->authorData($this->get(self::authorUrl('unit-review', 'unit-review-steps'))->assertOk()->getContent());

        $this->assertTrue($data->tokens->group);
        $this->assertSame([], $data->tokens->declarations);
    }
}
