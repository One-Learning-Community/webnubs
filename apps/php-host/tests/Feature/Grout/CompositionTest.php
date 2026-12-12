<?php

namespace Tests\Feature\Grout;

use App\Grout\Authoring\StructureCheck;
use App\Grout\Authoring\WidgetIds;
use App\Models\ContentInstance;
use App\Models\InstalledModule;
use Database\Seeders\ConformanceContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use RuntimeException;
use Tests\Feature\Grout\Concerns\ComposesContent;
use Tests\TestCase;

/**
 * Content composition, the tracer (quick task 260928-g4h, Task 1): create content, add a widget
 * from the installed modules into the working copy, publish it, and see the content page carry
 * it. Every write is validated whole (the host's own rules, then content-validate's
 * envelope-structure.js and the viewer's checkGates in node) and refused whole.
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

    // The tracer ----------------------------------------------------------------------------

    #[Test]
    public function create_answers_the_composition_page_and_writes_an_empty_published_copy_and_an_empty_draft(): void
    {
        $answer = self::answer($this->op('/author/content', ['title' => 'Earth facts'])->assertOk());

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
        $this->assertSame(['widgets' => '[]', 'draft_widgets' => '[]'], self::columns($publicId));
    }

    #[Test]
    public function create_generates_a_fresh_public_id_that_collides_with_nothing(): void
    {
        $suffixes = ['aaaa', 'aaaa', 'bbbb'];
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
            $answer = self::answer($this->op('/author/content', ['title' => $title])->assertOk());
            $this->assertFalse($answer->ok, json_encode($title));
            $this->assertSame('host:title', $answer->rule);
            $this->assertNotSame('', $answer->message);
        }

        $this->assertSame($count, ContentInstance::count());
    }

    #[Test]
    public function add_appends_a_legible_entry_to_the_draft_with_an_empty_object_config_and_the_floor_config_version(): void
    {
        $publicId = $this->createContent();

        $answer = self::answer($this->op("/author/content/{$publicId}/widgets", ['module' => self::ESTIMATE, 'name' => 'Earth circumference'])->assertOk());

        $this->assertSame(['ok', 'focus'], array_keys(get_object_vars($answer)));
        $this->assertTrue($answer->ok);
        $this->assertMatchesRegularExpression('/^earth-circumference-[a-z][a-z0-9]{3}$/', $answer->focus);

        $columns = self::columns($publicId);
        $this->assertSame('[]', $columns['widgets'], 'nothing is published by an add');
        $draft = json_decode($columns['draft_widgets'], false, 512, JSON_THROW_ON_ERROR);
        $this->assertCount(1, $draft);
        $this->assertSame(['widgetId', 'module', 'config', 'configVersion'], array_keys(get_object_vars($draft[0])));
        $this->assertSame($answer->focus, $draft[0]->widgetId);
        $this->assertSame(self::ESTIMATE, $draft[0]->module);
        $this->assertStringContainsString('"config":{}', $columns['draft_widgets']);
        $this->assertSame(1, $draft[0]->configVersion, 'webnubs-estimate ships no form schema, so the ENVELOPE-029 floor');
    }

    #[Test]
    public function an_added_module_with_a_form_schema_takes_its_installed_config_version(): void
    {
        $this->modules[self::MCQ]->forceFill(['config_version' => 3])->save();
        $publicId = $this->createContent();

        $this->addWidget($publicId, self::MCQ, 'Pick the gas');

        $this->assertSame(3, self::draft($publicId)[0]['configVersion']);
    }

    #[Test]
    public function an_unnamed_widget_is_named_after_its_module(): void
    {
        $publicId = $this->createContent();

        $this->assertMatchesRegularExpression('/^webnubs-estimate-[a-z][a-z0-9]{3}$/', $this->addWidget($publicId, self::ESTIMATE));
    }

    #[Test]
    public function publish_copies_the_draft_byte_for_byte_and_the_content_page_carries_it(): void
    {
        $publicId = $this->createContent();
        $widgetId = $this->addWidget($publicId, self::ESTIMATE, 'Earth circumference');
        $draft = self::columns($publicId)['draft_widgets'];

        $this->op("/author/content/{$publicId}/publish")->assertOk()->assertExactJson(['ok' => true]);

        $this->assertSame(['widgets' => $draft, 'draft_widgets' => null], self::columns($publicId));
        $html = $this->get("/content/{$publicId}")->assertOk()->getContent();
        preg_match('/<script type="application\/json" id="grout-data">(.*?)<\/script>/s', $html, $m);
        $entry = json_decode($m[1], false, 512, JSON_THROW_ON_ERROR)->content->widgets[0];
        $this->assertSame($widgetId, $entry->widgetId);
        $this->assertEquals(new \stdClass, $entry->config);
    }

    #[Test]
    public function a_dry_run_publish_checks_everything_and_writes_nothing(): void
    {
        $publicId = $this->createContent();
        $this->addWidget($publicId, self::ESTIMATE, 'Earth circumference');
        $before = self::columns($publicId);

        $this->assertTrue(self::answer($this->op("/author/content/{$publicId}/publish", ['dryRun' => true])->assertOk())->ok);
        $this->assertSame($before, self::columns($publicId), 'a dry run writes nothing');

        $mcq = $this->addWidget($publicId, self::MCQ, 'Pick the gas');
        $before = self::columns($publicId);
        $answer = self::answer($this->op("/author/content/{$publicId}/publish", ['dryRun' => true])->assertOk());
        $this->assertFalse($answer->ok);
        $this->assertSame('MIGRATE-044', $answer->rule, 'the same refusal a real publish gives');
        $this->assertSame($mcq, $answer->problems[0]->widgetId);
        $this->assertSame($before, self::columns($publicId));
    }

    #[Test]
    public function a_dry_run_answers_the_current_drafts_check_data_and_revision(): void
    {
        $publicId = $this->createContent();
        $estimate = $this->addWidget($publicId, self::ESTIMATE, 'Earth circumference');

        $answer = self::answer($this->op("/author/content/{$publicId}/publish", ['dryRun' => true])->assertOk());

        $this->assertSame(['ok', 'check', 'revision'], array_keys(get_object_vars($answer)));
        $this->assertSame([$estimate], array_column($answer->check->content->widgets, 'widgetId'));
        $this->assertObjectHasProperty('origins', $answer->check);
        $this->assertSame(hash('sha256', self::columns($publicId)['draft_widgets']), $answer->revision);
    }

    #[Test]
    public function a_dry_run_names_an_entry_whose_module_has_no_served_path_rather_than_dropping_it(): void
    {
        $publicId = $this->createContent();
        $unserved = $this->addWidget($publicId, self::ESTIMATE, 'Earth circumference');
        // Recorded, but not at a content-addressed path this host will emit: the viewer can't
        // load it, so the page can't ask it, and it must be named rather than skipped.
        InstalledModule::query()->where('path', self::ESTIMATE)->update(['served_path' => 'elsewhere/'.self::ESTIMATE]);

        $answer = self::answer($this->op("/author/content/{$publicId}/publish", ['dryRun' => true])->assertOk());

        $this->assertTrue($answer->ok);
        $this->assertSame([], $answer->check->content->widgets);
        $this->assertSame([$unserved], array_column($answer->check->unresolved, 'widgetId'));
        $this->assertStringContainsString('no content-addressed served path', $answer->check->unresolved[0]->message);
    }

    #[Test]
    public function a_publish_naming_a_revision_the_draft_has_moved_past_is_refused_and_writes_nothing(): void
    {
        $publicId = $this->createContent();
        $this->addWidget($publicId, self::ESTIMATE, 'Earth circumference');
        $checked = self::answer($this->op("/author/content/{$publicId}/publish", ['dryRun' => true])->assertOk())->revision;
        $this->addWidget($publicId, self::ESTIMATE, 'Added in another tab');
        $before = self::columns($publicId);

        $answer = self::answer($this->op("/author/content/{$publicId}/publish", ['revision' => $checked])->assertOk());
        $this->assertFalse($answer->ok);
        $this->assertSame('host:draft-changed', $answer->rule);
        $this->assertSame($before, self::columns($publicId));

        $current = self::answer($this->op("/author/content/{$publicId}/publish", ['dryRun' => true])->assertOk())->revision;
        $this->op("/author/content/{$publicId}/publish", ['revision' => $current])->assertOk()->assertExactJson(['ok' => true]);
        $this->assertNull(self::columns($publicId)['draft_widgets']);
    }

    #[Test]
    public function a_publish_body_other_than_empty_or_a_dry_run_is_malformed(): void
    {
        $publicId = $this->createContent();
        foreach ([['dryRun' => false, 'x' => 1], ['dry' => true], ['dryRun' => 'yes'], ['revision' => 7]] as $body) {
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

    // The publish gates ---------------------------------------------------------------------

    #[Test]
    public function an_added_mcq_needs_attention_and_publish_is_refused_naming_its_fields_and_editor(): void
    {
        $publicId = $this->createContent();
        $this->addWidget($publicId, self::ESTIMATE, 'Earth circumference');
        $mcq = $this->addWidget($publicId, self::MCQ, 'Pick the gas');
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
            $this->assertSame(route('author.widget.show', ['content' => $publicId, 'widget' => $mcq]), $problem->editUrl);
            $pointers[] = $problem->pointer;
        }
        sort($pointers);
        $this->assertSame(['/multipleAnswer', '/options', '/stem'], $pointers);
        $this->assertSame($before, self::columns($publicId));
    }

    #[Test]
    public function a_config_version_other_than_the_installed_one_is_refused_on_publish(): void
    {
        $publicId = $this->createContent();
        self::setDraft($publicId, [self::mcqEntry('pick-the-gas-abcd', self::validMcq(), 2)]);
        $before = self::columns($publicId);

        $answer = self::answer($this->op("/author/content/{$publicId}/publish")->assertOk());

        $this->assertSame('MIGRATE-035', $answer->rule);
        $this->assertSame('pick-the-gas-abcd', $answer->problems[0]->widgetId);
        $this->assertSame($before, self::columns($publicId));
    }

    #[Test]
    public function a_complete_but_invalid_config_is_refused_on_publish_by_the_browsers_validator(): void
    {
        $publicId = $this->createContent();
        $config = self::validMcq();
        $config->options[0]->id = '';
        self::setDraft($publicId, [self::mcqEntry('pick-the-gas-abcd', $config)]);
        $before = self::columns($publicId);

        $answer = self::answer($this->op("/author/content/{$publicId}/publish")->assertOk());

        $this->assertSame('FORM-026', $answer->rule);
        $this->assertContains('/options/0/id', array_column($answer->problems, 'pointer'));
        $this->assertSame($before, self::columns($publicId));
    }

    #[Test]
    public function a_complete_valid_draft_publishes(): void
    {
        $publicId = $this->createContent();
        self::setDraft($publicId, [self::mcqEntry('pick-the-gas-abcd', self::validMcq())]);

        $this->op("/author/content/{$publicId}/publish")->assertOk()->assertExactJson(['ok' => true]);

        $this->get("/content/{$publicId}")->assertOk();
    }

    // The whole-envelope check --------------------------------------------------------------

    #[Test]
    public function a_draft_carrying_a_duplicate_widget_id_refuses_every_operation_with_nothing_written(): void
    {
        $publicId = $this->createContent();
        self::setDraft($publicId, [self::mcqEntry('twin-abcd', self::validMcq()), self::mcqEntry('twin-abcd', self::validMcq())]);
        $before = self::columns($publicId);

        foreach ([['widgets', ['module' => self::ESTIMATE, 'name' => '']], ['publish', []]] as [$op, $body]) {
            $answer = self::answer($this->op("/author/content/{$publicId}/{$op}", $body)->assertOk());
            $this->assertFalse($answer->ok);
            $this->assertSame('ENVELOPE-007', $answer->rule, $op);
            $this->assertSame('/widgets/1/widgetId', $answer->problems[0]->pointer);
        }

        $this->assertSame($before, self::columns($publicId));
    }

    #[Test]
    public function a_dangling_slot_is_refused_as_envelope_031(): void
    {
        $publicId = $this->createContent();
        self::setDraft($publicId, [[
            'widgetId' => 'steps-abcd',
            'module' => 'widgets/webnubs-widget-container.js',
            'config' => new \stdClass,
            'configVersion' => 1,
            'slots' => [(object) ['slotId' => 'one', 'childWidgetId' => 'ghost', 'label' => 'Ghost']],
            'aggregationPolicy' => 'mean',
            'unattemptedChildPolicy' => 'count-as-zero',
        ]]);
        $before = self::columns($publicId);

        $answer = self::answer($this->op("/author/content/{$publicId}/widgets", ['module' => self::ESTIMATE, 'name' => ''])->assertOk());

        $this->assertSame('ENVELOPE-031', $answer->rule);
        $this->assertSame($before, self::columns($publicId));
    }

    #[Test]
    public function an_entry_carrying_a_position_or_an_unknown_key_is_refused(): void
    {
        $publicId = $this->createContent();

        foreach (['order' => 'ENVELOPE-027', 'colour' => 'ENVELOPE-028'] as $key => $named) {
            self::setDraft($publicId, [[...self::mcqEntry('pick-abcd', self::validMcq()), $key => 1]]);
            $before = self::columns($publicId);

            $answer = self::answer($this->op("/author/content/{$publicId}/widgets", ['module' => self::ESTIMATE, 'name' => ''])->assertOk());

            $this->assertSame('ENVELOPE-028', $answer->rule);
            $this->assertStringContainsString($named, $answer->message);
            $this->assertStringContainsString($key, $answer->message);
            $this->assertSame($before, self::columns($publicId));
        }
    }

    #[Test]
    public function an_entry_may_carry_theme_tokens_of_the_right_shape(): void
    {
        // ENVELOPE-036: an object of `--name` to strings. Which names a widget declares and
        // which values match their syntax is the viewer's to apply (ENVELOPE-037).
        $publicId = $this->createContent();

        self::setDraft($publicId, [[...self::mcqEntry('pick-abcd', self::validMcq()), 'tokens' => ['--wn-accent' => '#aa0000']]]);
        $answer = self::answer($this->op("/author/content/{$publicId}/widgets", ['module' => self::ESTIMATE, 'name' => ''])->assertOk());
        $this->assertNotSame('ENVELOPE-028', $answer->rule ?? null);
        $this->assertNotSame('ENVELOPE-036', $answer->rule ?? null);

        foreach ([['accent' => '#aa0000'], ['--wn-accent' => 8], ['#aa0000']] as $tokens) {
            self::setDraft($publicId, [[...self::mcqEntry('pick-abcd', self::validMcq()), 'tokens' => $tokens]]);
            $before = self::columns($publicId);
            $answer = self::answer($this->op("/author/content/{$publicId}/widgets", ['module' => self::ESTIMATE, 'name' => ''])->assertOk());
            $this->assertSame('ENVELOPE-036', $answer->rule, json_encode($tokens));
            $this->assertSame($before, self::columns($publicId));
        }
    }

    /** @return array<string, array{string}> */
    public static function brokenStructureChecks(): array
    {
        return [
            'exit 1' => ['process.exit(1);'],
            'not JSON' => ["process.stdout.write('ok');"],
            'the wrong shape' => ["process.stdout.write(JSON.stringify({faults: [{code: 'x'}]}));"],
            'an extra member' => ['process.stdout.write(JSON.stringify({faults: [], ok: true}));'],
            'a fault that is not a list' => ["process.stdout.write(JSON.stringify({faults: {code: 'x', pointer: '', message: ''}}));"],
        ];
    }

    #[Test]
    #[DataProvider('brokenStructureChecks')]
    public function a_structure_check_whose_run_is_not_a_verdict_fails_closed(string $script): void
    {
        $publicId = $this->createContent();
        $this->addWidget($publicId, self::ESTIMATE);
        $this->app->instance(StructureCheck::class, $this->standInStructureCheck("for await (const _ of process.stdin);\n{$script}\n"));
        $before = self::columns($publicId);

        $this->op("/author/content/{$publicId}/widgets", ['module' => self::ESTIMATE, 'name' => ''])
            ->assertStatus(503)->assertExactJson(['ok' => false, 'reason' => 'unavailable']);
        $this->op("/author/content/{$publicId}/publish")
            ->assertStatus(503)->assertExactJson(['ok' => false, 'reason' => 'unavailable']);

        $this->assertSame($before, self::columns($publicId));
    }

    #[Test]
    public function a_structure_check_that_times_out_fails_closed(): void
    {
        $publicId = $this->createContent();
        $this->app->instance(StructureCheck::class, $this->standInStructureCheck('await new Promise((resolve) => setTimeout(resolve, 5000));', 1));
        $before = self::columns($publicId);

        $this->op("/author/content/{$publicId}/widgets", ['module' => self::ESTIMATE, 'name' => ''])
            ->assertStatus(503)->assertExactJson(['ok' => false, 'reason' => 'unavailable']);

        $this->assertSame($before, self::columns($publicId));
    }

    #[Test]
    public function a_structure_check_with_nothing_to_run_fails_closed(): void
    {
        $publicId = $this->createContent();
        $this->app->instance(StructureCheck::class, new StructureCheck(base_path('scripts/check-structure.mjs'), $this->authorBase));

        $this->op("/author/content/{$publicId}/widgets", ['module' => self::ESTIMATE, 'name' => ''])->assertStatus(503);

        $this->assertSame(['widgets' => '[]', 'draft_widgets' => '[]'], self::columns($publicId));
    }

    // The module list -----------------------------------------------------------------------

    #[Test]
    public function the_probe_module_and_an_uninstalled_path_are_refused_and_the_probe_is_never_offered(): void
    {
        $this->installProbe();
        $publicId = $this->createContent();

        foreach (['widgets/grout-host-probe.js' => 'host:probe-module', 'widgets/nope.js' => 'host:module-not-installed'] as $module => $rule) {
            $answer = self::answer($this->op("/author/content/{$publicId}/widgets", ['module' => $module, 'name' => ''])->assertOk());
            $this->assertSame($rule, $answer->rule);
        }
        $this->assertSame(['widgets' => '[]', 'draft_widgets' => '[]'], self::columns($publicId));

        $html = $this->get("/author/content/{$publicId}")->assertOk()->getContent();
        $this->assertStringNotContainsString('grout-host-probe', $html);
        // The estimate is installed without a form schema, so Add names it rather than offering it.
        $this->assertStringContainsString('(widgets/webnubs-estimate.js)', $html);
        $this->assertStringNotContainsString('value="'.self::ESTIMATE.'"', $html);
        $this->assertStringContainsString('value="'.self::MCQ.'"', $html);
    }

    // Atomicity -----------------------------------------------------------------------------

    #[Test]
    public function a_fault_after_the_update_leaves_both_columns_unchanged(): void
    {
        $publicId = $this->createContent();
        $this->addWidget($publicId, self::ESTIMATE);
        $before = self::columns($publicId);
        ContentInstance::saved(fn () => throw new RuntimeException('fault after the UPDATE'));

        foreach ([['widgets', ['module' => self::ESTIMATE, 'name' => '']], ['publish', []]] as [$op, $body]) {
            $response = $this->op("/author/content/{$publicId}/{$op}", $body);
            $this->assertGreaterThanOrEqual(500, $response->getStatusCode(), $op);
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
            $this->op('/author/content', ['title' => 'x'])->assertNotFound();
            $this->op("/author/content/{$publicId}/widgets", ['module' => self::ESTIMATE, 'name' => ''])->assertNotFound();
            $this->op("/author/content/{$publicId}/publish")->assertNotFound();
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

        foreach (["/author/content/{$publicId}/widgets" => '{"module":"'.self::ESTIMATE.'","name":""}', "/author/content/{$publicId}/publish" => '{}', '/author/content' => '{"title":"x"}'] as $uri => $raw) {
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
            '/author/content' => ['{nope', '[]', '{}', '{"title":1}', '{"title":"x","extra":1}', '{"title":'.$deep.'}'],
            "/author/content/{$publicId}/widgets" => ['{}', '{"module":"'.self::ESTIMATE.'"}', '{"module":1,"name":""}', '{"module":"'.self::ESTIMATE.'","name":null}', '{"module":"'.self::ESTIMATE.'","name":"","x":1}'],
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
        $this->op("/author/content/{$id}/widgets", ['module' => self::ESTIMATE, 'name' => ''])->assertNotFound();
        $this->op("/author/content/{$id}/publish")->assertNotFound();
        $this->assertStringNotContainsString($id, $this->get('/author')->assertOk()->getContent());

        $this->assertSame($before, self::columns($id));
    }

    // The pages -----------------------------------------------------------------------------

    #[Test]
    public function both_pages_carry_the_content_pages_csp_and_exactly_one_module_script_the_compose_script(): void
    {
        $publicId = $this->createContent();
        $blank = fn (string $csp) => preg_replace("/'nonce-[^']+'/", "'nonce-X'", $csp);
        $contentCsp = $this->get('/content/photosynthesis-demo')->headers->get('Content-Security-Policy');

        foreach (['/author', "/author/content/{$publicId}"] as $uri) {
            $page = $this->get($uri)->assertOk();
            $csp = $page->headers->get('Content-Security-Policy');
            $this->assertSame($blank($contentCsp), $blank($csp), $uri);
            $scriptSrc = collect(explode(';', $csp))->first(fn ($d) => str_starts_with(trim($d), 'script-src'));
            $this->assertMatchesRegularExpression("/^\s*script-src 'self' blob: 'nonce-[^']+'$/", $scriptSrc);

            preg_match_all('/<script\b([^>]*)>/', $page->getContent(), $scripts);
            $modules = array_values(array_filter($scripts[1], fn ($a) => str_contains($a, 'type="module"')));
            $this->assertCount(1, $modules, $uri);
            $this->assertMatchesRegularExpression('#src="'.preg_quote(asset('grout/compose.js'), '#').'\?v=[0-9a-f]{16}"#', $modules[0]);
            foreach ($scripts[1] as $attributes) {
                // The compose page's import map is the render path's, nonced: its Publish imports
                // the runtime viewer to ask each widget about its config (LIFECYCLE-031).
                $this->assertTrue(
                    str_contains($attributes, 'type="module"')
                    || str_contains($attributes, 'type="application/json"')
                    || preg_match('/^ type="importmap" nonce="[^"]+"$/', $attributes) === 1,
                    "<script{$attributes}>",
                );
            }

            $text = self::text($page->getContent());
            $this->assertStringContainsString('unauthenticated local authoring surface', $text);
            $this->assertStringContainsString('the last write wins', $text);
        }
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
        $this->assertSame($hostile, self::composeData($this->get("/author/content/{$publicId}")->getContent())->content->title);
    }

    #[Test]
    public function the_compose_page_lists_the_authoring_copy_in_order_with_positions_and_editor_links(): void
    {
        $publicId = $this->createContent();
        $estimate = $this->addWidget($publicId, self::ESTIMATE, 'Earth circumference');
        $mcq = $this->addWidget($publicId, self::MCQ, 'Pick the gas');

        $html = $this->get("/author/content/{$publicId}")->assertOk()->getContent();

        $this->assertSame(1, preg_match_all('/<ol\b[^>]*id="widget-list"/', $html));
        preg_match_all('/<li data-widget-id="([^"]+)"/', $html, $items);
        $this->assertSame([$estimate, $mcq], $items[1]);
        $text = self::text($html);
        $this->assertStringContainsString("{$estimate} (position 1 of 2)", $text);
        $this->assertStringContainsString("{$mcq} (position 2 of 2)", $text);
        $this->assertStringContainsString('href="'.route('author.widget.show', ['content' => $publicId, 'widget' => $mcq]).'"', $html);
        $this->assertStringNotContainsString(route('author.widget.show', ['content' => $publicId, 'widget' => $estimate]), $html);
        $this->assertStringContainsString('<h1 id="compose-heading" tabindex="-1">', $html);
        $this->assertStringContainsString('<div id="compose-refusal" tabindex="-1" hidden', $html);
    }

    #[Test]
    public function add_offers_only_modules_with_a_form_schema_and_names_the_others(): void
    {
        $publicId = $this->createContent();

        $html = $this->get("/author/content/{$publicId}")->assertOk()->getContent();

        preg_match('/<form data-op="add">(.*?)<\/form>/s', $html, $leafForm);
        $this->assertStringContainsString('value="'.self::MCQ.'"', $leafForm[1]);
        $this->assertStringNotContainsString('value="'.self::ESTIMATE.'"', $leafForm[1]);
        $this->assertMatchesRegularExpression(
            '/Not offered: [^<]*\(widgets\/webnubs-estimate\.js\)\. It was installed without an authoring form, so it can(\'|&#039;)t be configured here\./',
            self::text($html),
        );
    }

    #[Test]
    public function the_compose_page_carries_the_render_path_import_map(): void
    {
        $publicId = $this->createContent();
        $response = $this->get("/author/content/{$publicId}")->assertOk();
        $html = $response->getContent();

        preg_match('/<script type="importmap" nonce="([^"]+)">/', $html, $importMap);
        $this->assertNotEmpty($importMap, 'the compose page carries a nonced import map');
        $this->assertStringContainsString("'nonce-{$importMap[1]}'", (string) $response->headers->get('Content-Security-Policy'));

        $this->assertObjectNotHasProperty('check', self::composeData($html), 'Publish takes its check data from the dry run, not from the page');
    }

    // Confinement ---------------------------------------------------------------------------

    #[Test]
    public function the_draft_column_is_named_only_by_the_model_and_the_composer(): void
    {
        $files = [];
        foreach (File::allFiles(app_path()) as $file) {
            if (str_contains((string) file_get_contents($file->getPathname()), 'draft_widgets')) {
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
            preg_match('/<script type="application\/json" id="grout-data">(.*?)<\/script>/s', $this->get('/content/estimation-demo')->assertOk()->getContent(), $m);

            return preg_replace('/"token":"grt_[A-Za-z0-9_-]{43}"/', '"token":"grt_masked"', $m[1]);
        };
        $before = $data();

        $this->addWidget('estimation-demo', self::MCQ, 'Unpublished');

        $this->assertCount(3, self::draft('estimation-demo'));
        $this->assertSame($before, $data());
    }

    #[Test]
    public function the_compose_script_carries_its_integrity_on_both_pages(): void
    {
        $publicId = $this->createContent();
        $sri = 'sha384-'.base64_encode(hash_file('sha384', public_path('grout/compose.js'), true));
        foreach (['/author', "/author/content/{$publicId}"] as $uri) {
            $html = $this->get($uri)->assertOk()->getContent();
            $this->assertMatchesRegularExpression('#src="[^"]+/grout/compose\.js\?v=[0-9a-f]{16}" integrity="'.preg_quote($sri, '#').'"#', $html, $uri);
        }
    }

    #[Test]
    public function the_compose_script_builds_no_markup_from_strings(): void
    {
        $source = (string) file_get_contents(public_path('grout/compose.js'));
        $code = preg_replace(['#/\*.*?\*/#s', '#(^|[^:])//[^\n]*#'], ['', '$1'], $source);

        foreach (['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write'] as $sink) {
            $this->assertStringNotContainsString($sink, $code);
        }
        $this->assertStringContainsString('textContent', $code);
        $this->assertStringContainsString('X-CSRF-TOKEN', $code);
    }

    // ---------------------------------------------------------------------------------------

    private function createContentWithToken(): string
    {
        $this->get('/author')->assertOk();
        $answer = self::answer($this->postRaw('/author/content', '{"title":"Earth facts"}', ['HTTP_X_CSRF_TOKEN' => session()->token()])->assertOk());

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
