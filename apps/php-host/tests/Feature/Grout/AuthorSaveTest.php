<?php

namespace Tests\Feature\Grout;

use App\Models\ContentInstance;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use stdClass;
use Tests\Feature\Grout\Concerns\ComposesContent;
use Tests\TestCase;
use WebNubs\Laravel\Delivery\Content\ModuleReferences;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Registry\Models\InstalledModuleFile;

/**
 * The author page's one save (nested containers, part 2): `PUT /author/content/{content}` with
 * the editor's whole document, `{content: {widgets, metadata?}}`, checked whole and written to
 * the draft; and the page's `widgets`, which the editor's `loadWidget` reads on this host.
 */
class AuthorSaveTest extends TestCase
{
    use ComposesContent;
    use RefreshDatabase;

    private const SAVE = '/author/content/photosynthesis-demo';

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
        $this->tearDownAuthoring();

        parent::tearDown();
    }

    // Saving ----------------------------------------------------------------------------------

    #[Test]
    public function a_valid_nested_document_is_stored_as_the_draft_with_its_metadata_and_learners_see_nothing_yet(): void
    {
        $published = self::columns('photosynthesis-demo')['widgets'];
        $metadata = (object) ['assets' => [(object) ['source' => 'https://example.test/leaf.png', 'title' => 'A leaf']]];

        $this->save(self::nested(), $metadata)->assertOk()->assertExactJson(['ok' => true]);

        $stored = json_decode(self::columns('photosynthesis-demo')['draft_widgets']);
        $this->assertSame(['stepper-a', 'stepper-b', 'mcq-a', 'mcq-b', 'mcq-c'], array_map(fn ($w) => $w->widgetId, $stored));
        $this->assertSame(['s-1', 's-2'], array_map(fn ($s) => $s->slotId, $stored[0]->slots));
        $this->assertSame($published, self::columns('photosynthesis-demo')['widgets'], 'the published copy is untouched');
        $this->assertSame(
            json_encode($metadata, self::JSON_FLAGS),
            DB::table('content_instances')->where('public_id', 'photosynthesis-demo')->value('draft_metadata'),
        );
    }

    #[Test]
    public function an_attributed_asset_saves_and_publishes_and_an_unattributed_one_is_refused(): void
    {
        $this->attachDistribution($this->modules['widgets/webnubs-widget-flashcard.js'], 'flashcard');
        $card = [
            'widgetId' => 'cards',
            'module' => 'widgets/webnubs-widget-flashcard.js',
            'configVersion' => 1,
            'config' => (object) ['cards' => [(object) ['front' => 'Leaf', 'back' => 'A leaf.', 'image' => (object) ['src' => 'https://example.test/leaf.png', 'alt' => 'A green leaf']]]],
        ];
        $metadata = (object) ['assets' => [(object) ['source' => 'https://example.test/leaf.png', 'title' => 'A leaf']]];

        $this->save([$card], $metadata)->assertOk()->assertExactJson(['ok' => true]);
        $this->op('/author/content/photosynthesis-demo/publish')->assertOk()->assertExactJson(['ok' => true]);

        $refused = self::answer($this->save([$card])->assertOk());
        $this->assertFalse($refused->ok);
        $this->assertSame('/widgets/0/config/cards/0/image/src', $refused->problems[0]->pointer);
    }

    #[Test]
    public function a_document_without_metadata_stores_none(): void
    {
        $this->save(self::nested())->assertOk()->assertExactJson(['ok' => true]);

        $this->assertNull(DB::table('content_instances')->where('public_id', 'photosynthesis-demo')->value('draft_metadata'));
    }

    #[Test]
    public function a_top_level_list_of_two_widgets_saves(): void
    {
        $this->save([self::mcq('mcq-a'), self::mcq('mcq-b')])->assertOk()->assertExactJson(['ok' => true]);

        $this->assertCount(2, ContentInstance::where('public_id', 'photosynthesis-demo')->sole()->authoringWidgets());
    }

    #[Test]
    public function a_container_whose_settings_lack_a_slot_is_refused_by_the_agreement_rule_and_nothing_is_written(): void
    {
        $before = self::columns('photosynthesis-demo');
        $widgets = self::nested();
        $widgets[0]['config'] = (object) ['steps' => [(object) ['slot' => 's-1']]];

        $answer = self::answer($this->save($widgets)->assertOk());

        $this->assertFalse($answer->ok);
        $this->assertSame('invalid', $answer->reason);
        $this->assertSame('envelope:config-slot-missing', $answer->rule);
        $this->assertSame('/widgets/0/slots/1', $answer->problems[0]->pointer);
        $this->assertSame('stepper-a', $answer->problems[0]->widgetId);
        $this->assertSame($before, self::columns('photosynthesis-demo'));
    }

    #[Test]
    public function slots_on_a_widget_with_no_slot_field_are_refused(): void
    {
        $widgets = [self::mcq('mcq-a'), self::mcq('mcq-b')];
        $widgets[0]['slots'] = [(object) ['slotId' => 's-1', 'childWidgetId' => 'mcq-b', 'label' => 'B']];
        $widgets[0]['aggregationPolicy'] = 'mean';
        $widgets[0]['unattemptedChildPolicy'] = 'count-as-zero';

        $answer = self::answer($this->save($widgets)->assertOk());

        $this->assertSame('envelope:slots-without-slot-field', $answer->rule);
        $this->assertSame('/widgets/0/slots', $answer->problems[0]->pointer);
    }

    #[Test]
    public function a_container_without_its_policies_is_refused(): void
    {
        $widgets = self::nested();
        unset($widgets[0]['aggregationPolicy']);

        $answer = self::answer($this->save($widgets)->assertOk());

        $this->assertSame('ENVELOPE-033', $answer->rule);
        $this->assertSame('/widgets/0/aggregationPolicy', $answer->problems[0]->pointer);
    }

    #[Test]
    public function an_invalid_setting_two_levels_down_is_refused_with_a_whole_document_pointer(): void
    {
        $widgets = self::nested();
        $widgets[4]['config'] = clone $widgets[4]['config'];
        $widgets[4]['config']->stem = 42;

        $answer = self::answer($this->save($widgets)->assertOk());

        $this->assertSame('FORM-055', $answer->rule);
        $this->assertSame('/widgets/4/config/stem', $answer->problems[0]->pointer);
        $this->assertSame('mcq-c', $answer->problems[0]->widgetId);
    }

    #[Test]
    public function an_unfinished_widget_is_saved_as_a_draft_and_refused_at_publish(): void
    {
        $widgets = [self::mcq('mcq-a')];
        $widgets[0]['config'] = new stdClass;

        $this->save($widgets)->assertOk()->assertExactJson(['ok' => true]);
        $this->assertSame('{}', json_encode(json_decode(self::columns('photosynthesis-demo')['draft_widgets'])[0]->config));

        $answer = self::answer($this->op('/author/content/photosynthesis-demo/publish')->assertOk());
        $this->assertSame('MIGRATE-044', $answer->rule);
        $this->assertStringStartsWith('/widgets/0/config/', $answer->problems[0]->pointer);
    }

    #[Test]
    public function a_saved_draft_publishes_and_the_content_page_renders_it(): void
    {
        $this->save(self::nested())->assertOk();

        $this->op('/author/content/photosynthesis-demo/publish')->assertOk()->assertExactJson(['ok' => true]);

        $columns = self::columns('photosynthesis-demo');
        $this->assertNull($columns['draft_widgets']);
        $this->assertSame(['stepper-a', 'stepper-b', 'mcq-a', 'mcq-b', 'mcq-c'], array_map(fn ($w) => $w->widgetId, json_decode($columns['widgets'])));
        $this->get('/content/photosynthesis-demo')->assertOk();
    }

    #[Test]
    public function what_an_author_reads_carries_no_requirement_number(): void
    {
        $broken = self::nested();
        unset($broken[0]['aggregationPolicy']);
        $settings = [self::mcq('mcq-a')];
        $settings[0]['config'] = clone $settings[0]['config'];
        $settings[0]['config']->stem = 42;

        foreach ([$broken, $settings] as $widgets) {
            $answer = self::answer($this->save($widgets)->assertOk());
            $this->assertDoesNotMatchRegularExpression('/[A-Z]+-\d{3}/', $answer->message);
        }
    }

    // Not a save --------------------------------------------------------------------------------

    #[Test]
    public function a_body_that_is_not_a_whole_document_is_malformed_and_writes_nothing(): void
    {
        $before = self::columns('photosynthesis-demo');

        foreach ([
            '', 'null', '[]', '{}',
            '{"config":{},"configVersion":1}',
            '{"content":[]}',
            '{"content":{}}',
            '{"content":{"widgets":{}}}',
            '{"content":{"widgets":[1]}}',
            '{"content":{"widgets":[],"metadata":[]}}',
            '{"content":{"widgets":[],"extra":1}}',
            '{"content":{"widgets":[]},"extra":1}',
        ] as $raw) {
            $this->putRaw(self::SAVE, $raw)->assertStatus(422)->assertExactJson(['ok' => false, 'reason' => 'malformed']);
        }
        $this->putRaw(self::SAVE, '{"content":{"widgets":[]},"pad":"'.str_repeat('x', 1048576).'"}')->assertStatus(413);

        $this->assertSame($before, self::columns('photosynthesis-demo'));
    }

    #[Test]
    public function a_save_without_a_csrf_token_or_from_another_site_is_refused(): void
    {
        $this->enforceCsrf();
        $this->get(self::SAVE)->assertOk();
        $before = self::columns('photosynthesis-demo');
        $raw = json_encode(['content' => ['widgets' => self::nested()]], self::JSON_FLAGS);

        $this->putRaw(self::SAVE, $raw)->assertStatus(419);
        $this->putRaw(self::SAVE, $raw, ['HTTP_SEC_FETCH_SITE' => 'cross-site'])->assertStatus(419);
        $this->assertSame($before, self::columns('photosynthesis-demo'));

        $this->putRaw(self::SAVE, $raw, ['HTTP_X_CSRF_TOKEN' => session()->token()])->assertOk()->assertExactJson(['ok' => true]);
    }

    #[Test]
    public function the_removed_composition_and_per_widget_routes_are_gone(): void
    {
        foreach ([
            ['GET', '/author/content/photosynthesis-demo/widgets/photosynthesis-inputs'],
            ['PUT', '/author/content/photosynthesis-demo/widgets/photosynthesis-inputs'],
            ['POST', '/author/content/photosynthesis-demo/widgets'],
            ['POST', '/author/content/photosynthesis-demo/move'],
            ['POST', '/author/content/photosynthesis-demo/duplicate'],
            ['POST', '/author/content/photosynthesis-demo/rename'],
            ['POST', '/author/content/photosynthesis-demo/remove'],
            ['PUT', '/author/content/photosynthesis-demo/container'],
            ['GET', '/author/content/unit-review/containers/unit-review-steps'],
            ['GET', '/author/widget-type?module=widgets/webnubs-widget-mcq.js'],
        ] as [$method, $uri]) {
            $this->call($method, $uri, [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'], '{}')
                ->assertNotFound();
        }
    }

    // The widget types ------------------------------------------------------------------------

    #[Test]
    public function a_widget_type_answers_the_installed_facts_same_origin_file_urls_and_its_module_reference(): void
    {
        $mcq = $this->modules[self::MCQ];
        $reference = app(ModuleReferences::class)->for($mcq);
        $row = fn (FileRole $role, string $locale = '') => InstalledModuleFile::where('installed_module_id', $mcq->id)
            ->where('role', $role->value)->where('locale', $locale)->sole();

        foreach ([self::MCQ, $reference['url']] as $key) {
            $type = $this->widgetOnPage($key);

            $this->assertEquals((object) [
                'path' => self::MCQ,
                'configVersion' => 1,
                'customFieldTags' => [],
                'reference' => (object) $reference,
                // An entry pinned to a version the page's widgetTypes does not list is named by this.
                'name' => 'Multiple choice',
            ], $type->module);
            $this->assertSame(url("/author/files/{$mcq->id}/form-schema/-/".substr($row(FileRole::FormSchema)->stored_path, 0, 16)), $type->files->formSchema);
            $this->assertSame(url("/author/files/{$mcq->id}/catalog/en/".substr($row(FileRole::Catalog, 'en')->stored_path, 0, 16)), $type->files->catalog);
            $this->assertNull($type->files->migrations);
            $this->assertNull($type->files->authoring);
            $this->assertNull($type->tokens);
        }
    }

    #[Test]
    public function a_widget_type_with_an_authoring_module_hands_the_editor_its_address_and_tags(): void
    {
        // AUTHORING-005: the editor registers a custom field's class from the installed file,
        // so it needs that file's address, and the tag set the install fixed (AUTHORING-002).
        $mcq = $this->modules[self::MCQ];
        $mcq->forceFill(['custom_field_tags' => ['acme-swatch-field']])->save();
        $bytes = 'export const customFields = {};';
        $file = $this->storeFile($mcq, FileRole::AuthoringModule, '', $bytes);

        $type = $this->widgetOnPage(self::MCQ);

        $this->assertSame(['acme-swatch-field'], $type->module->customFieldTags);
        $this->assertSame(url("/author/files/{$mcq->id}/authoring-module/-/".substr($file->stored_path, 0, 16)), $type->files->authoring);
        $served = $this->get($type->files->authoring)->assertOk();
        $this->assertSame($bytes, $served->getContent());
        $this->assertStringStartsWith('text/javascript', (string) $served->headers->get('Content-Type'));
    }

    #[Test]
    public function a_widget_that_is_not_installed_or_offers_no_editor_is_not_on_the_page(): void
    {
        $this->assertNull($this->widgetOnPage('widgets/nothing.js'));
        $this->assertNull($this->widgetOnPage('widgets/webnubs-estimate.js'));
    }

    #[Test]
    public function with_authoring_off_the_save_is_not_found(): void
    {
        config(['grout.authoring.enabled' => false]);

        $this->save(self::nested())->assertNotFound();
    }

    #[Test]
    public function conformance_content_is_never_saved(): void
    {
        config(['grout.conformance.enabled' => true]);
        $this->seed(\Database\Seeders\ConformanceContentSeeder::class);
        $id = ContentInstance::where('conformance', true)->value('public_id');

        $this->putRaw("/author/content/{$id}", '{"content":{"widgets":[]}}')->assertNotFound();
        $this->get("/author/content/{$id}")->assertNotFound();
    }

    // ---------------------------------------------------------------------------------------

    private function save(array $widgets, ?object $metadata = null)
    {
        $content = ['widgets' => $widgets];
        if ($metadata !== null) {
            $content['metadata'] = $metadata;
        }

        return $this->putRaw(self::SAVE, json_encode(['content' => $content], self::JSON_FLAGS | JSON_THROW_ON_ERROR));
    }

    /** @return array<string, mixed> */
    private static function mcq(string $widgetId): array
    {
        return ['widgetId' => $widgetId, 'module' => self::MCQ, 'config' => self::mcqConfig(), 'configVersion' => 1];
    }

    /**
     * A stepper holding an MCQ and a stepper of two MCQs: config and slots agree, both
     * containers carry their policies.
     *
     * @return list<array<string, mixed>>
     */
    private static function nested(): array
    {
        $stepper = fn (string $id, array $slots) => [
            'widgetId' => $id,
            'module' => self::CONTAINER,
            'config' => (object) ['steps' => array_map(fn ($s) => (object) ['slot' => $s[0]], $slots)],
            'configVersion' => 2,
            'slots' => array_map(fn ($s) => (object) ['slotId' => $s[0], 'childWidgetId' => $s[1], 'label' => $s[2]], $slots),
            'aggregationPolicy' => 'mean',
            'unattemptedChildPolicy' => 'count-as-zero',
        ];

        return [
            $stepper('stepper-a', [['s-1', 'mcq-a', 'Which gas'], ['s-2', 'stepper-b', 'Two more']]),
            $stepper('stepper-b', [['s-3', 'mcq-b', 'First'], ['s-4', 'mcq-c', 'Second']]),
            self::mcq('mcq-a'),
            self::mcq('mcq-b'),
            self::mcq('mcq-c'),
        ];
    }
}
