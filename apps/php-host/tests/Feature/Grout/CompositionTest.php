<?php

namespace Tests\Feature\Grout;

use App\Grout\Authoring\WidgetIds;
use App\Models\ContentInstance;
use Database\Seeders\ConformanceContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use PHPUnit\Framework\Attributes\Test;
use RuntimeException;
use Tests\Feature\Grout\Concerns\ComposesContent;
use Tests\TestCase;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * Content around the author page's editor: create content from a root widget (or as a copy),
 * save the whole document, publish it, and see the content page carry it. Every write is
 * validated whole (the host's own rules, then the envelope check: structure, gates and slot
 * agreement) and refused whole.
 *
 * The node checks run for real against the workspace, except where a stand-in proves the
 * transport fails closed.
 */
class CompositionTest extends TestCase
{
    use ComposesContent;
    use RefreshDatabase;

    private const PUBLIC_ID = '/^[a-z0-9]+(-[a-z0-9]+)*-[a-z][a-z0-9]{3}$/';

    private const ESTIMATE = 'widgets/webnubs-estimate.js';

    private const MCQ = 'widgets/webnubs-widget-mcq.js';

    private const CONTAINER = 'widgets/webnubs-widget-container.js';

    protected function setUp(): void
    {
        parent::setUp();

        $this->setUpAuthoring();
        $this->authorWorld();
    }

    protected function tearDown(): void
    {
        ContentInstance::flushEventListeners();
        $this->tearDownAuthoring();

        parent::tearDown();
    }

    // Creating -------------------------------------------------------------------------------

    #[Test]
    public function create_answers_the_author_page_and_writes_nothing_published_and_a_draft_of_one_root_widget(): void
    {
        $answer = self::answer($this->op('/author/content', ['title' => 'Earth facts', 'module' => self::ESTIMATE])->assertOk());

        $this->assertSame(['ok', 'url'], array_keys(get_object_vars($answer)));
        $this->assertTrue($answer->ok);
        $publicId = basename(parse_url($answer->url, PHP_URL_PATH));
        $this->assertMatchesRegularExpression(self::PUBLIC_ID, $publicId);
        $this->assertStringStartsWith('earth-facts-', $publicId);
        $this->assertSame(route('author.compose', $publicId), $answer->url);

        $row = ContentInstance::where('public_id', $publicId)->sole();
        $this->assertSame('Earth facts', $row->title);
        $this->assertSame(1, $row->schema_version);
        $this->assertFalse($row->conformance);
        $columns = self::columns($publicId);
        $this->assertSame('[]', $columns['widgets']);
        $draft = json_decode($columns['draft_widgets'], false, 512, JSON_THROW_ON_ERROR);
        $this->assertCount(1, $draft);
        $this->assertSame(['widgetId', 'module', 'config', 'configVersion'], array_keys(get_object_vars($draft[0])));
        $this->assertMatchesRegularExpression('/^webnubs-estimate-[a-z][a-z0-9]{3}$/', $draft[0]->widgetId);
        // The spec's {url, integrity}: the hash names the module, whatever path it has later.
        $this->assertSame(InstalledModule::current()->where('path', self::ESTIMATE)->sole()->integrity->toSri(), $draft[0]->module->integrity, 'the SRI spelling INTEGRITY-014 requires');
        $this->assertStringContainsString('"config":{}', $columns['draft_widgets']);
        $this->assertSame(1, $draft[0]->configVersion, 'webnubs-estimate ships no form schema, so the ENVELOPE-029 floor');
    }

    #[Test]
    public function a_root_with_a_form_schema_takes_its_installed_config_version_and_a_container_root_starts_with_no_slots_and_no_policies(): void
    {
        $this->modules[self::MCQ]->forceFill(['config_version' => 3])->save();
        $this->assertSame(3, self::draft($this->createContent('Pick', self::MCQ))[0]['configVersion']);

        $stepper = self::draft($this->createContent('Steps', self::CONTAINER))[0];
        $this->assertSame([], $stepper['slots']);
        $this->assertArrayNotHasKey('aggregationPolicy', $stepper, 'ENVELOPE-033: the author chooses, in the editor');
        $this->assertArrayNotHasKey('unattemptedChildPolicy', $stepper);
    }

    #[Test]
    public function create_generates_a_fresh_public_id_that_collides_with_nothing(): void
    {
        $suffixes = ['aaaa', 'aaaa', 'bbbb', 'cccc'];
        $this->app->instance(WidgetIds::class, new WidgetIds(function () use (&$suffixes) {
            return array_shift($suffixes);
        }));
        ContentInstance::create(['public_id' => 'earth-facts-aaaa', 'title' => 'x', 'schema_version' => 1, 'widgets' => []]);

        $this->assertSame('earth-facts-bbbb', $this->createContent('Earth facts'));
    }

    #[Test]
    public function a_title_that_is_blank_too_long_or_carries_a_control_character_is_refused(): void
    {
        $count = ContentInstance::count();

        foreach (['', '   ', str_repeat('x', 201), "a\u{0007}b", "a\u{2028}b"] as $title) {
            $answer = self::answer($this->op('/author/content', ['title' => $title, 'module' => self::MCQ])->assertOk());
            $this->assertFalse($answer->ok, json_encode($title));
            $this->assertSame('host:title', $answer->rule);
            $this->assertNotSame('', $answer->message);
        }

        $this->assertSame($count, ContentInstance::count());
    }

    #[Test]
    public function the_probe_module_and_an_uninstalled_path_are_refused_as_a_root_and_the_probe_is_never_offered(): void
    {
        $this->installProbe();
        $count = ContentInstance::count();

        foreach (['widgets/grout-host-probe.js' => 'host:probe-module', 'widgets/nope.js' => 'host:module-not-installed'] as $module => $rule) {
            $answer = self::answer($this->op('/author/content', ['title' => 'x', 'module' => $module])->assertOk());
            $this->assertSame($rule, $answer->rule);
        }
        $this->assertSame($count, ContentInstance::count());

        $html = $this->get('/author')->assertOk()->getContent();
        $this->assertStringNotContainsString('grout-host-probe', $html);
        // A module with no form schema has no editor, so new content never starts from one.
        $this->assertStringNotContainsString('value="'.self::ESTIMATE.'"', $html);
        $this->assertStringContainsString('value="'.self::MCQ.'"', $html);
        $publicId = $this->createContent();
        $this->assertStringNotContainsString('grout-host-probe', $this->get("/author/content/{$publicId}")->assertOk()->getContent());
    }

    #[Test]
    public function a_copy_keeps_the_sources_authoring_copy_and_metadata_under_a_new_id(): void
    {
        $source = ContentInstance::where('public_id', 'photosynthesis-demo')->sole();
        $source->writeDraft($source->widgets, (object) ['assets' => []]);
        $source->save();

        $answer = self::answer($this->op('/author/content', ['title' => 'Copy', 'copyOf' => 'photosynthesis-demo'])->assertOk());
        $copy = basename(parse_url($answer->url, PHP_URL_PATH));

        $this->assertSame(self::columns('photosynthesis-demo')['draft_widgets'], self::columns($copy)['draft_widgets']);
        $this->assertEquals((object) ['assets' => []], ContentInstance::where('public_id', $copy)->sole()->authoringMetadata());
        $this->assertSame('[]', self::columns($copy)['widgets']);
    }

    // Publishing -------------------------------------------------------------------------------

    #[Test]
    public function publish_copies_the_draft_byte_for_byte_and_the_content_page_carries_it(): void
    {
        $publicId = $this->createContent('Earth facts', self::ESTIMATE);
        $widgetId = self::rootWidgetId($publicId);
        $draft = self::columns($publicId)['draft_widgets'];

        $this->op("/author/content/{$publicId}/publish")->assertOk()->assertExactJson(['ok' => true]);

        $this->assertSame(['widgets' => $draft, 'draft_widgets' => null], self::columns($publicId));
        $html = $this->get("/content/{$publicId}")->assertOk()->getContent();
        preg_match('/<script type="application\/json" data-grout-data>(.*?)<\/script>/s', $html, $m);
        $entry = json_decode($m[1], false, 512, JSON_THROW_ON_ERROR)->content->widgets[0];
        $this->assertSame($widgetId, $entry->widgetId);
        $this->assertEquals(new \stdClass, $entry->config);
    }

    #[Test]
    public function a_publish_body_other_than_empty_is_malformed(): void
    {
        $publicId = $this->createContent();
        foreach ([['dryRun' => true], ['dry' => true], ['revision' => 'x']] as $body) {
            $this->op("/author/content/{$publicId}/publish", $body)->assertStatus(422);
        }
    }

    #[Test]
    public function publishing_with_no_draft_is_a_no_op(): void
    {
        $before = self::columns('photosynthesis-demo');

        $this->op('/author/content/photosynthesis-demo/publish')->assertOk()->assertExactJson(['ok' => true]);

        $this->assertSame($before, self::columns('photosynthesis-demo'));
    }

    #[Test]
    public function discard_throws_the_draft_away_and_leaves_the_published_copy(): void
    {
        $before = self::columns('photosynthesis-demo');
        $this->saveDocument('photosynthesis-demo', [self::mcqEntry('pick-abcd', self::validMcq())])->assertOk()->assertExactJson(['ok' => true]);
        $this->assertNotNull(self::columns('photosynthesis-demo')['draft_widgets']);

        $this->op('/author/content/photosynthesis-demo/discard')->assertOk();

        $this->assertSame($before, self::columns('photosynthesis-demo'));
    }

    #[Test]
    public function discard_refuses_content_never_published_and_keeps_its_draft(): void
    {
        $publicId = $this->createContent('Never published', self::MCQ);
        $before = self::columns($publicId);

        $answer = self::answer($this->op("/author/content/{$publicId}/discard")->assertOk());

        $this->assertFalse($answer->ok);
        $this->assertSame('host:never-published', $answer->rule);
        $this->assertSame($before, self::columns($publicId), 'the draft is all there is, and it stays');
    }

    #[Test]
    public function a_new_mcq_needs_attention_and_publish_is_refused_naming_its_fields(): void
    {
        $publicId = $this->createContent('Pick the gas', self::MCQ);
        $mcq = self::rootWidgetId($publicId);
        $before = self::columns($publicId);

        $answer = self::answer($this->op("/author/content/{$publicId}/publish")->assertOk());

        $this->assertSame(['ok', 'rule', 'message', 'problems'], array_keys(get_object_vars($answer)));
        $this->assertFalse($answer->ok);
        $this->assertSame('MIGRATE-044', $answer->rule);
        $this->assertSame($answer->problems[0]->message, $answer->message);
        $pointers = [];
        foreach ($answer->problems as $problem) {
            $this->assertSame('MIGRATE-044', $problem->rule);
            $this->assertSame($mcq, $problem->widgetId);
            $pointers[] = $problem->pointer;
        }
        sort($pointers);
        $this->assertSame(['/widgets/0/config/options', '/widgets/0/config/stem'], $pointers);
        $this->assertSame($before, self::columns($publicId));
    }

    #[Test]
    public function a_config_version_other_than_the_installed_one_is_refused_on_save_and_on_publish(): void
    {
        $publicId = $this->createContent();
        $before = self::columns($publicId);

        $answer = self::answer($this->saveDocument($publicId, [self::mcqEntry('pick-the-gas-abcd', self::validMcq(), 2)])->assertOk());
        $this->assertSame('MIGRATE-035', $answer->rule);
        $this->assertSame($before, self::columns($publicId));

        self::setDraft($publicId, [self::mcqEntry('pick-the-gas-abcd', self::validMcq(), 2)]);
        $before = self::columns($publicId);
        $answer = self::answer($this->op("/author/content/{$publicId}/publish")->assertOk());
        $this->assertSame('MIGRATE-035', $answer->rule);
        $this->assertSame('pick-the-gas-abcd', $answer->problems[0]->widgetId);
        $this->assertSame($before, self::columns($publicId));
    }

    #[Test]
    public function a_complete_but_invalid_config_is_refused_by_the_browsers_validator(): void
    {
        $publicId = $this->createContent();
        $config = self::validMcq();
        $config->options[0]->id = '';
        $before = self::columns($publicId);

        $answer = self::answer($this->saveDocument($publicId, [self::mcqEntry('pick-the-gas-abcd', $config)])->assertOk());

        $this->assertSame('FORM-055', $answer->rule);
        $this->assertContains('/widgets/0/config/options/0/id', array_column($answer->problems, 'pointer'));
        $this->assertSame($before, self::columns($publicId));
    }

    #[Test]
    public function a_complete_valid_document_saves_and_publishes(): void
    {
        $publicId = $this->createContent();
        $this->saveDocument($publicId, [self::mcqEntry('pick-the-gas-abcd', self::validMcq())])->assertOk()->assertExactJson(['ok' => true]);

        $this->op("/author/content/{$publicId}/publish")->assertOk()->assertExactJson(['ok' => true]);

        $this->get("/content/{$publicId}")->assertOk();
    }

    // The whole-envelope check --------------------------------------------------------------

    #[Test]
    public function a_duplicate_widget_id_refuses_the_save_and_the_publish_with_nothing_written(): void
    {
        $publicId = $this->createContent();
        $twins = [self::mcqEntry('twin-abcd', self::validMcq()), self::mcqEntry('twin-abcd', self::validMcq())];

        $before = self::columns($publicId);
        $answer = self::answer($this->saveDocument($publicId, $twins)->assertOk());
        $this->assertSame('ENVELOPE-007', $answer->rule);
        $this->assertSame('/widgets/1/widgetId', $answer->problems[0]->pointer);
        $this->assertSame($before, self::columns($publicId));

        self::setDraft($publicId, $twins);
        $before = self::columns($publicId);
        $answer = self::answer($this->op("/author/content/{$publicId}/publish")->assertOk());
        $this->assertSame('ENVELOPE-007', $answer->rule);
        $this->assertSame($before, self::columns($publicId));
    }

    #[Test]
    public function a_dangling_slot_is_refused_as_envelope_031(): void
    {
        $publicId = $this->createContent();
        $before = self::columns($publicId);

        $answer = self::answer($this->saveDocument($publicId, [[
            'widgetId' => 'steps-abcd',
            'module' => self::CONTAINER,
            'config' => (object) ['steps' => [(object) ['slot' => 'one']]],
            'configVersion' => 2,
            'slots' => [(object) ['slotId' => 'one', 'childWidgetId' => 'ghost', 'label' => 'Ghost']],
            'aggregationPolicy' => 'mean',
            'unattemptedChildPolicy' => 'count-as-zero',
        ]])->assertOk());

        $this->assertSame('ENVELOPE-031', $answer->rule);
        $this->assertSame($before, self::columns($publicId));
    }

    #[Test]
    public function an_entry_carrying_a_position_or_an_unknown_key_is_refused(): void
    {
        $publicId = $this->createContent();

        foreach (['order', 'colour'] as $key) {
            $before = self::columns($publicId);

            $answer = self::answer($this->saveDocument($publicId, [[...self::mcqEntry('pick-abcd', self::validMcq()), $key => 1]])->assertOk());

            $this->assertSame('ENVELOPE-028', $answer->rule);
            $this->assertStringContainsString("\"{$key}\"", $answer->message);
            $this->assertSame($before, self::columns($publicId));
        }
    }

    #[Test]
    public function an_entry_may_carry_theme_tokens_of_the_right_shape(): void
    {
        // ENVELOPE-036: an object of `--name` to strings. Which names a widget declares and
        // which values match their syntax is the viewer's to apply (ENVELOPE-037).
        $publicId = $this->createContent();

        $this->saveDocument($publicId, [[...self::mcqEntry('pick-abcd', self::validMcq()), 'tokens' => ['--wn-accent' => '#aa0000']]])
            ->assertOk()->assertExactJson(['ok' => true]);

        foreach ([['accent' => '#aa0000'], ['--wn-accent' => 8], ['#aa0000']] as $tokens) {
            $before = self::columns($publicId);
            $answer = self::answer($this->saveDocument($publicId, [[...self::mcqEntry('pick-abcd', self::validMcq()), 'tokens' => $tokens]])->assertOk());
            $this->assertSame('ENVELOPE-036', $answer->rule, json_encode($tokens));
            $this->assertSame($before, self::columns($publicId));
        }
    }

    #[Test]
    public function a_check_that_cannot_run_fails_closed(): void
    {
        $publicId = $this->createContent('Pick the gas', self::MCQ);
        $this->damageFormSchema($this->modules[self::MCQ]);
        $before = self::columns($publicId);

        $this->saveDocument($publicId, self::draft($publicId))
            ->assertStatus(503)->assertExactJson(['ok' => false, 'reason' => 'unavailable']);
        $this->op("/author/content/{$publicId}/publish")
            ->assertStatus(503)->assertExactJson(['ok' => false, 'reason' => 'unavailable']);

        $this->assertSame($before, self::columns($publicId));
    }

    #[Test]
    public function an_entry_naming_the_probe_or_an_uninstalled_module_is_refused(): void
    {
        $this->installProbe();
        $publicId = $this->createContent();

        foreach (['widgets/grout-host-probe.js' => 'host:probe-module', 'widgets/nope.js' => 'document:module-not-installed'] as $module => $rule) {
            $answer = self::answer($this->saveDocument($publicId, [['widgetId' => 'x-abcd', 'module' => $module, 'config' => new \stdClass, 'configVersion' => 1]])->assertOk());
            $this->assertSame($rule, $answer->rule);
        }
    }

    #[Test]
    public function an_emptied_document_saves_and_publishes(): void
    {
        $this->saveDocument('photosynthesis-demo', [])->assertOk()->assertExactJson(['ok' => true]);
        $this->op('/author/content/photosynthesis-demo/publish')->assertOk()->assertExactJson(['ok' => true]);
        $this->assertSame('[]', self::columns('photosynthesis-demo')['widgets']);
    }

    #[Test]
    public function a_copy_is_made_of_content_whose_settings_no_longer_pass(): void
    {
        self::setDraft('photosynthesis-demo', [self::mcqEntry('pick-abcd', (object) ['stem' => 42, 'options' => 'none'], 7)]);

        $this->op('/author/content', ['title' => 'Copy', 'copyOf' => 'photosynthesis-demo'])->assertOk()->assertJsonPath('ok', true);

        self::setDraft('photosynthesis-demo', [['colour' => 1] + self::mcqEntry('pick-abcd', self::validMcq())]);
        $this->op('/author/content', ['title' => 'Copy', 'copyOf' => 'photosynthesis-demo'])->assertOk()->assertJsonPath('rule', 'ENVELOPE-028');
    }

    #[Test]
    public function a_copy_is_made_although_a_widgets_form_schema_is_damaged(): void
    {
        self::setDraft('photosynthesis-demo', [self::mcqEntry('pick-abcd', self::validMcq())]);
        $this->damageFormSchema($this->modules[self::MCQ]);

        $this->op('/author/content', ['title' => 'Copy', 'copyOf' => 'photosynthesis-demo'])->assertOk()->assertJsonPath('ok', true);
    }

    #[Test]
    public function a_label_over_200_characters_is_refused_on_this_host(): void
    {
        $publicId = $this->createContent('Steps', self::CONTAINER);
        $answer = self::answer($this->saveDocument($publicId, [[
            'widgetId' => 'steps-abcd', 'module' => self::CONTAINER, 'configVersion' => 2,
            'config' => (object) ['steps' => [(object) ['slot' => 'one']]],
            'slots' => [(object) ['slotId' => 'one', 'childWidgetId' => 'q-abcd', 'label' => str_repeat('x', 201)]],
            'aggregationPolicy' => 'mean', 'unattemptedChildPolicy' => 'count-as-zero',
        ], self::mcqEntry('q-abcd', self::validMcq())])->assertOk());

        $this->assertSame('host:label', $answer->rule);
        $this->assertSame('/widgets/0/slots/0/label', $answer->problems[0]->pointer);
    }

    // Atomicity -----------------------------------------------------------------------------

    #[Test]
    public function a_fault_after_the_update_leaves_both_columns_unchanged(): void
    {
        $publicId = $this->createContent('Earth facts', self::ESTIMATE);
        $before = self::columns($publicId);
        $draft = self::draft($publicId);
        ContentInstance::saved(fn () => throw new RuntimeException('fault after the UPDATE'));

        foreach ([$this->saveDocument($publicId, $draft), $this->op("/author/content/{$publicId}/publish")] as $response) {
            $this->assertGreaterThanOrEqual(500, $response->getStatusCode());
            $this->assertStringNotContainsString('"ok":true', (string) $response->getContent());
        }

        $this->assertSame($before, self::columns($publicId));
    }

    // Transport and gate --------------------------------------------------------------------

    #[Test]
    public function every_route_is_not_found_unless_authoring_is_strictly_true(): void
    {
        $publicId = $this->createContent();
        $before = self::columns($publicId);
        $count = ContentInstance::count();

        foreach ([false, 'true'] as $value) {
            config(['grout.authoring.enabled' => $value]);

            $this->get('/author')->assertNotFound();
            $this->get("/author/content/{$publicId}")->assertNotFound();
            $this->op('/author/content', ['title' => 'x', 'module' => self::MCQ])->assertNotFound();
            $this->saveDocument($publicId, [])->assertNotFound();
            $this->op("/author/content/{$publicId}/publish")->assertNotFound();
            $this->op("/author/content/{$publicId}/discard")->assertNotFound();
        }

        $this->assertSame($before, self::columns($publicId));
        $this->assertSame($count, ContentInstance::count());
    }

    #[Test]
    public function a_write_without_a_csrf_token_or_from_another_site_is_refused(): void
    {
        $this->enforceCsrf();
        $publicId = $this->createContentWithToken();
        $before = self::columns($publicId);
        $count = ContentInstance::count();

        foreach (["/author/content/{$publicId}/publish" => '{}', "/author/content/{$publicId}/discard" => '{}', '/author/content' => '{"title":"x","module":"'.self::MCQ.'"}'] as $uri => $raw) {
            $this->postRaw($uri, $raw)->assertStatus(419);
            $this->postRaw($uri, $raw, ['HTTP_SEC_FETCH_SITE' => 'cross-site'])->assertStatus(419);
        }

        $this->assertSame($before, self::columns($publicId));
        $this->assertSame($count, ContentInstance::count());
        $this->postRaw("/author/content/{$publicId}/publish", '{}', ['HTTP_X_CSRF_TOKEN' => session()->token()])->assertOk();
    }

    #[Test]
    public function a_body_that_is_not_exactly_the_operation_is_malformed_and_one_over_a_mebibyte_is_too_large(): void
    {
        $publicId = $this->createContent();
        $before = self::columns($publicId);
        $count = ContentInstance::count();
        $deep = str_repeat('[', 64).str_repeat(']', 64);

        foreach ([
            '/author/content' => ['{nope', '[]', '{}', '{"title":"x"}', '{"title":1,"module":"m"}', '{"title":"x","module":1}', '{"title":"x","module":"m","copyOf":"c"}', '{"title":"x","module":"m","extra":1}', '{"title":'.$deep.',"module":"m"}'],
            "/author/content/{$publicId}/publish" => ['[]', '{"x":1}', '"x"'],
        ] as $uri => $bodies) {
            foreach ($bodies as $raw) {
                $this->postRaw($uri, $raw)->assertStatus(422)->assertExactJson(['ok' => false, 'reason' => 'malformed']);
            }
            $this->postRaw($uri, '{"title":"'.str_repeat('x', 1048576).'"}')->assertStatus(413);
        }

        $this->assertSame($before, self::columns($publicId));
        $this->assertSame($count, ContentInstance::count());
    }

    #[Test]
    public function conformance_content_is_never_composed(): void
    {
        config(['grout.conformance.enabled' => true]);
        $this->seed(ConformanceContentSeeder::class);
        $id = 'grout-conformance-channel';
        $before = self::columns($id);

        $this->get("/author/content/{$id}")->assertNotFound();
        $this->saveDocument($id, [])->assertNotFound();
        $this->op("/author/content/{$id}/publish")->assertNotFound();
        $this->op('/author/content', ['title' => 'x', 'copyOf' => $id])->assertOk()->assertJsonPath('rule', 'host:no-such-content');
        $this->assertStringNotContainsString($id, $this->get('/author')->assertOk()->getContent());

        $this->assertSame($before, self::columns($id));
    }

    // The content list ----------------------------------------------------------------------

    #[Test]
    public function the_content_list_carries_the_content_pages_csp_and_exactly_one_module_script_with_its_integrity(): void
    {
        $blank = fn (string $csp) => preg_replace("/'nonce-[^']+'/", "'nonce-X'", $csp);
        $contentCsp = $this->get('/content/photosynthesis-demo')->headers->get('Content-Security-Policy');

        $page = $this->get('/author')->assertOk();
        $csp = $page->headers->get('Content-Security-Policy');
        $this->assertSame($blank($contentCsp), $blank($csp));

        preg_match_all('/<script\b([^>]*)>/', $page->getContent(), $scripts);
        $modules = array_values(array_filter($scripts[1], fn ($a) => str_contains($a, 'type="module"')));
        $this->assertCount(1, $modules);
        $sri = 'sha384-'.base64_encode(hash_file('sha384', public_path('grout/author-index.js'), true));
        $this->assertMatchesRegularExpression('#src="'.preg_quote(asset('grout/author-index.js'), '#').'\?v=[0-9a-f]{16}" integrity="'.preg_quote($sri, '#').'"#', $modules[0]);
        foreach ($scripts[1] as $attributes) {
            $this->assertTrue(str_contains($attributes, 'type="module"') || str_contains($attributes, 'type="application/json"'), "<script{$attributes}>");
        }

        $text = self::text($page->getContent());
        $this->assertStringContainsString('unauthenticated local authoring surface', $text);
        $this->assertStringContainsString('the last write wins', $text);
    }

    #[Test]
    public function a_hostile_title_is_only_ever_escaped(): void
    {
        $hostile = '</script><img src=x onerror=alert(1)>';
        $publicId = $this->createContent($hostile);

        foreach (['/author', "/author/content/{$publicId}"] as $uri) {
            $html = $this->get($uri)->assertOk()->getContent();
            $this->assertStringNotContainsString('<img src=x', $html, $uri);
            $this->assertStringContainsString('&lt;/script&gt;&lt;img src=x onerror=alert(1)&gt;', $html, $uri);
        }
        $this->assertSame($hostile, $this->authorData($this->get("/author/content/{$publicId}")->getContent())->title);
    }

    #[Test]
    public function the_index_script_builds_no_markup_from_strings(): void
    {
        $source = (string) file_get_contents(public_path('grout/author-index.js'));
        $code = preg_replace(['#/\*.*?\*/#s', '#(^|[^:])//[^\n]*#'], ['', '$1'], $source);

        foreach (['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write'] as $sink) {
            $this->assertStringNotContainsString($sink, $code);
        }
        $this->assertStringContainsString('textContent', $code);
        $this->assertStringContainsString('X-CSRF-TOKEN', $code);
    }

    // Confinement ---------------------------------------------------------------------------

    #[Test]
    public function the_draft_columns_are_named_only_by_the_model_and_the_composer(): void
    {
        $files = [];
        foreach (File::allFiles(app_path()) as $file) {
            $source = (string) file_get_contents($file->getPathname());
            if (str_contains($source, 'draft_widgets') || str_contains($source, 'draft_metadata')) {
                $files[] = $file->getRelativePathname();
            }
        }
        sort($files);

        $this->assertSame(['Grout/Authoring/ContentComposer.php', 'Models/ContentInstance.php'], $files);
    }

    #[Test]
    public function a_seeded_content_page_is_byte_identical_while_its_content_has_a_draft(): void
    {
        $data = function (): string {
            preg_match('/<script type="application\/json" data-grout-data>(.*?)<\/script>/s', $this->get('/content/photosynthesis-demo')->assertOk()->getContent(), $m);

            return preg_replace('/"token":"grt_[A-Za-z0-9_-]{43}"/', '"token":"grt_masked"', $m[1]);
        };
        $before = $data();

        $this->saveDocument('photosynthesis-demo', [self::mcqEntry('unpublished-abcd', self::validMcq())])->assertOk()->assertExactJson(['ok' => true]);

        $this->assertSame('unpublished-abcd', self::draft('photosynthesis-demo')[0]['widgetId']);
        $this->assertSame($before, $data());
    }

    // ---------------------------------------------------------------------------------------

    private function createContentWithToken(): string
    {
        $this->get('/author')->assertOk();
        $answer = self::answer($this->postRaw('/author/content', '{"title":"Earth facts","module":"'.self::MCQ.'"}', ['HTTP_X_CSRF_TOKEN' => session()->token()])->assertOk());

        return basename(parse_url($answer->url, PHP_URL_PATH));
    }

    private static function validMcq(): object
    {
        return json_decode(json_encode([
            'stem' => 'Which gas?',
            'multipleAnswer' => false,
            'options' => [
                ['id' => 'a', 'label' => 'Oxygen', 'correct' => true],
                ['id' => 'b', 'label' => 'Argon', 'correct' => false],
            ],
        ]));
    }

    /** @return array<string, mixed> */
    private static function mcqEntry(string $widgetId, object $config, int $configVersion = 1): array
    {
        return ['widgetId' => $widgetId, 'module' => self::MCQ, 'config' => $config, 'configVersion' => $configVersion];
    }
}
