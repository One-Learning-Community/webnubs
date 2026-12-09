<?php

namespace Tests\Feature\Grout;

use App\Models\ContentInstance;
use Database\Seeders\ConformanceContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use RuntimeException;
use Tests\Feature\Grout\Concerns\ComposesContent;
use Tests\Feature\Grout\Concerns\SendsGroutBearer;
use Tests\TestCase;

/**
 * The widget-list operations (quick task 260928-g4h, Task 2): move, duplicate, rename, remove,
 * discard and copy content, each validated whole and written in one transaction, and none of
 * them touching a learner state, event or incident row (L6).
 */
class CompositionOperationsTest extends TestCase
{
    use ComposesContent;
    use RefreshDatabase;
    use SendsGroutBearer;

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

    // Move ----------------------------------------------------------------------------------

    #[Test]
    public function move_swaps_an_entry_with_its_neighbour_and_writes_no_position(): void
    {
        [$publicId, $a, $b, $c] = $this->threeWidgets();
        $keysBefore = array_map(fn ($e) => array_keys($e), self::draft($publicId));

        $this->op("/author/content/{$publicId}/move", ['widgetId' => $b, 'direction' => 'up'])
            ->assertOk()->assertExactJson(['ok' => true, 'focus' => $b]);
        $this->assertSame([$b, $a, $c], array_column(self::draft($publicId), 'widgetId'));

        $this->op("/author/content/{$publicId}/move", ['widgetId' => $b, 'direction' => 'down'])->assertOk();
        $this->op("/author/content/{$publicId}/move", ['widgetId' => $b, 'direction' => 'down'])->assertOk();
        $this->assertSame([$a, $c, $b], array_column(self::draft($publicId), 'widgetId'));

        $this->assertSame($keysBefore, array_map(fn ($e) => array_keys($e), self::draft($publicId)), 'every entry keeps its key set');
        $raw = self::columns($publicId)['draft_widgets'];
        foreach (['order', 'index', 'position'] as $key) {
            $this->assertStringNotContainsString("\"{$key}\"", $raw, 'ENVELOPE-027');
        }
    }

    #[Test]
    public function moving_past_either_end_is_refused_and_an_unknown_direction_is_malformed(): void
    {
        [$publicId, $a, , $c] = $this->threeWidgets();
        $before = self::columns($publicId);

        foreach ([[$a, 'up'], [$c, 'down']] as [$id, $direction]) {
            $answer = self::answer($this->op("/author/content/{$publicId}/move", ['widgetId' => $id, 'direction' => $direction])->assertOk());
            $this->assertSame('host:order-boundary', $answer->rule);
        }
        $this->op("/author/content/{$publicId}/move", ['widgetId' => $a, 'direction' => 'left'])->assertStatus(422);
        $this->op("/author/content/{$publicId}/move", ['widgetId' => $a])->assertStatus(422);

        $this->assertSame($before, self::columns($publicId));
    }

    // Duplicate -----------------------------------------------------------------------------

    #[Test]
    public function duplicate_places_a_fresh_id_right_after_the_source_with_a_deep_copied_config(): void
    {
        $publicId = $this->createContent();
        $estimate = $this->addWidget($publicId, self::ESTIMATE, 'Earth circumference');
        $config = json_decode('{"a":{},"b":[],"0":"z"}');
        self::setDraft($publicId, [
            ['widgetId' => 'pick-the-gas-k2q7', 'module' => self::MCQ, 'config' => $config, 'configVersion' => 1],
            self::draft($publicId)[0],
        ]);

        $answer = self::answer($this->op("/author/content/{$publicId}/duplicate", ['widgetId' => 'pick-the-gas-k2q7'])->assertOk());

        $this->assertTrue($answer->ok);
        $this->assertMatchesRegularExpression('/^pick-the-gas-[a-z][a-z0-9]{3}$/', $answer->focus);
        $this->assertNotSame('pick-the-gas-k2q7', $answer->focus);
        $draft = json_decode(self::columns($publicId)['draft_widgets']);
        $this->assertSame(['pick-the-gas-k2q7', $answer->focus, $estimate], array_column($draft, 'widgetId'));
        $this->assertSame('{"a":{},"b":[],"0":"z"}', json_encode($draft[1]->config, self::JSON_FLAGS));
        $this->assertSame(json_encode($draft[0]->config, self::JSON_FLAGS), json_encode($draft[1]->config, self::JSON_FLAGS));
        $this->assertSame(array_keys(get_object_vars($draft[0])), array_keys(get_object_vars($draft[1])));

        // Mutating the copy never reaches the source: configure the copy through part 2's save.
        $valid = '{"config":{"stem":"Which gas?","multipleAnswer":false,"options":[{"id":"a","label":"Oxygen","correct":true},{"id":"b","label":"Argon","correct":false}]},"configVersion":1}';
        $this->putRaw(self::authorUrl($publicId, $answer->focus), $valid)->assertOk()->assertExactJson(['ok' => true]);
        $after = json_decode(self::columns($publicId)['draft_widgets']);
        $this->assertSame('{"a":{},"b":[],"0":"z"}', json_encode($after[0]->config, self::JSON_FLAGS));
        $this->assertSame('Which gas?', $after[1]->config->stem);
    }

    #[Test]
    public function a_duplicated_container_copies_its_policies_and_no_structure(): void
    {
        $publicId = $this->containerFixture();

        $copy = self::answer($this->op("/author/content/{$publicId}/duplicate", ['widgetId' => 'steps-abcd'])->assertOk())->focus;

        $entry = collect(self::draft($publicId))->firstWhere('widgetId', $copy);
        $this->assertSame([], $entry['slots']);
        $this->assertSame('mean', $entry['aggregationPolicy']);
        $this->assertSame('count-as-zero', $entry['unattemptedChildPolicy']);
        $this->assertArrayNotHasKey('gates', $entry);
        $this->assertSame(['widgetId', 'module', 'config', 'configVersion', 'slots', 'aggregationPolicy', 'unattemptedChildPolicy'], array_keys($entry));
    }

    // Rename --------------------------------------------------------------------------------

    #[Test]
    public function rename_rewrites_every_slot_reference_in_the_same_write(): void
    {
        $publicId = $this->containerFixture();

        $this->op("/author/content/{$publicId}/rename", ['widgetId' => 'gas-abcd', 'newWidgetId' => 'which-gas'])
            ->assertOk()->assertExactJson(['ok' => true, 'focus' => 'which-gas']);

        $draft = self::draft($publicId);
        $this->assertSame(['steps-abcd', 'which-gas', 'hours-abcd'], array_column($draft, 'widgetId'));
        $this->assertSame(['which-gas', 'hours-abcd'], array_map(fn ($slot) => $slot->childWidgetId, $draft[0]['slots']));
        $this->assertSame(['one', 'two'], array_map(fn ($slot) => $slot->slotId, $draft[0]['slots']));
    }

    #[Test]
    public function an_id_that_is_taken_positional_unaddressable_or_invisible_is_refused(): void
    {
        [$publicId, $a, $b] = $this->threeWidgets();
        $before = self::columns($publicId);

        foreach ([
            $b => 'ENVELOPE-007',
            'widget-2' => 'ENVELOPE-008',
            '3' => 'ENVELOPE-008',
            'q1' => 'ENVELOPE-008',
            'Item_0' => 'ENVELOPE-008',
            '' => 'ENVELOPE-007',
            '.' => 'host:id-policy',
            '..' => 'host:id-policy',
            str_repeat('x', 101) => 'host:id-policy',
            "a\u{0007}b" => 'host:id-policy',
            "a\u{2028}b" => 'host:id-policy',
            ' lead' => 'host:id-policy',
            'trail ' => 'host:id-policy',
        ] as $id => $rule) {
            $answer = self::answer($this->op("/author/content/{$publicId}/rename", ['widgetId' => $a, 'newWidgetId' => (string) $id])->assertOk());
            $this->assertFalse($answer->ok, json_encode($id));
            $this->assertSame($rule, $answer->rule, json_encode($id));
        }

        $this->assertSame($before, self::columns($publicId));
    }

    #[Test]
    public function an_id_holding_orphaned_state_or_removed_from_the_draft_is_retired(): void
    {
        $content = ContentInstance::where('public_id', 'estimation-demo')->sole();
        DB::table('learner_states')->insert([
            'learner_key' => str_repeat('a', 32), 'content_instance_id' => $content->id, 'widget_id' => 'ghost-abcd',
            'value' => '"x"', 'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->op('/author/content/estimation-demo/remove', ['widgetId' => 'estimation-earth-circumference'])->assertOk();
        $before = self::columns('estimation-demo');

        foreach (['ghost-abcd', 'estimation-earth-circumference'] as $retired) {
            $answer = self::answer($this->op('/author/content/estimation-demo/rename', ['widgetId' => 'estimation-seconds-per-day', 'newWidgetId' => $retired])->assertOk());
            $this->assertSame('host:id-retired', $answer->rule, $retired);
            $this->assertStringContainsString('ENVELOPE-011', $answer->message);
        }

        $this->assertSame($before, self::columns('estimation-demo'));
    }

    // Remove --------------------------------------------------------------------------------

    #[Test]
    public function remove_drops_the_entry_and_answers_no_focus(): void
    {
        [$publicId, $a, $b, $c] = $this->threeWidgets();

        $this->op("/author/content/{$publicId}/remove", ['widgetId' => $b])->assertOk()->assertExactJson(['ok' => true, 'focus' => null]);

        $this->assertSame([$a, $c], array_column(self::draft($publicId), 'widgetId'));
    }

    #[Test]
    public function a_slotted_child_and_a_container_that_still_holds_children_cannot_be_removed(): void
    {
        $publicId = $this->containerFixture();
        $before = self::columns($publicId);

        $child = self::answer($this->op("/author/content/{$publicId}/remove", ['widgetId' => 'gas-abcd'])->assertOk());
        $this->assertSame('host:slotted-child', $child->rule);
        $this->assertStringContainsString('steps-abcd', $child->message);
        $this->assertStringContainsString('Pick the gas', $child->message);

        $container = self::answer($this->op("/author/content/{$publicId}/remove", ['widgetId' => 'steps-abcd'])->assertOk());
        $this->assertSame('host:container-not-empty', $container->rule);

        $this->assertSame($before, self::columns($publicId));
    }

    // Discard -------------------------------------------------------------------------------

    #[Test]
    public function discard_clears_the_draft_and_is_a_no_op_without_one(): void
    {
        $published = self::columns('estimation-demo')['widgets'];
        $this->addWidget('estimation-demo', self::ESTIMATE);
        $this->assertNotNull(self::columns('estimation-demo')['draft_widgets']);

        $this->op('/author/content/estimation-demo/discard')->assertOk()->assertExactJson(['ok' => true]);
        $this->assertSame(['widgets' => $published, 'draft_widgets' => null], self::columns('estimation-demo'));

        $this->op('/author/content/estimation-demo/discard')->assertOk()->assertExactJson(['ok' => true]);
        $this->assertSame(['widgets' => $published, 'draft_widgets' => null], self::columns('estimation-demo'));
    }

    // Copy content --------------------------------------------------------------------------

    #[Test]
    public function copying_content_makes_a_fresh_instance_whose_draft_is_the_sources_authoring_copy(): void
    {
        $this->seedLearnerRows();
        $rowsBefore = DB::table('learner_states')->count();

        $answer = self::answer($this->op('/author/content', ['title' => 'Unit review again', 'copyOf' => 'unit-review'])->assertOk());

        $publicId = basename(parse_url($answer->url, PHP_URL_PATH));
        $this->assertMatchesRegularExpression('/^unit-review-again-[a-z][a-z0-9]{3}$/', $publicId);
        $this->assertSame(['widgets' => '[]', 'draft_widgets' => self::columns('unit-review')['widgets']], self::columns($publicId));
        $this->assertSame($rowsBefore, DB::table('learner_states')->count(), 'no learner state is copied');
        $this->assertSame(0, DB::table('learner_states')->where('content_instance_id', ContentInstance::where('public_id', $publicId)->value('id'))->count());

        $this->assertStringNotContainsString($publicId, $this->get('/')->assertOk()->getContent(), 'nothing published, so not on the learner index');
        $this->op("/author/content/{$publicId}/publish")->assertOk()->assertExactJson(['ok' => true]);
        $this->assertStringContainsString($publicId, $this->get('/')->assertOk()->getContent());
    }

    #[Test]
    public function copying_missing_or_conformance_content_is_refused(): void
    {
        config(['grout.conformance.enabled' => true]);
        $this->seed(ConformanceContentSeeder::class);
        $count = ContentInstance::withoutGlobalScopes()->count();

        foreach (['no-such-content', 'grout-conformance-channel'] as $source) {
            $answer = self::answer($this->op('/author/content', ['title' => 'Copy', 'copyOf' => $source])->assertOk());
            $this->assertSame('host:no-such-content', $answer->rule);
        }
        $this->op('/author/content', ['title' => 'Copy', 'copyOf' => 1])->assertStatus(422);

        $this->assertSame($count, ContentInstance::withoutGlobalScopes()->count());
    }

    // Shared --------------------------------------------------------------------------------

    #[Test]
    public function an_unknown_widget_is_not_found_for_every_operation(): void
    {
        [$publicId] = $this->threeWidgets();
        $before = self::columns($publicId);

        $this->op("/author/content/{$publicId}/move", ['widgetId' => 'nope', 'direction' => 'up'])->assertNotFound();
        $this->op("/author/content/{$publicId}/duplicate", ['widgetId' => 'nope'])->assertNotFound();
        $this->op("/author/content/{$publicId}/rename", ['widgetId' => 'nope', 'newWidgetId' => 'fine-name'])->assertNotFound();
        $this->op("/author/content/{$publicId}/remove", ['widgetId' => 'nope'])->assertNotFound();

        $this->assertSame($before, self::columns($publicId));
    }

    #[Test]
    public function no_list_operation_or_publish_touches_a_learner_row_and_a_removed_widgets_state_stays_listed(): void
    {
        $this->seedLearnerRows();
        $learnerA = session('grout.learner_key');
        $tables = fn () => array_map(
            fn (string $table) => DB::table($table)->orderBy('id')->get()->map(fn ($row) => (array) $row)->all(),
            ['learner_states' => 'learner_states', 'learning_events' => 'learning_events', 'state_incidents' => 'state_incidents'],
        );
        $before = $tables();

        $this->op('/author/content/estimation-demo/move', ['widgetId' => 'estimation-earth-circumference', 'direction' => 'up'])->assertOk();
        $copy = self::answer($this->op('/author/content/estimation-demo/duplicate', ['widgetId' => 'estimation-seconds-per-day'])->assertOk())->focus;
        $this->op('/author/content/estimation-demo/rename', ['widgetId' => $copy, 'newWidgetId' => 'seconds-again'])->assertOk();
        $this->op('/author/content/estimation-demo/discard')->assertOk();
        $this->op('/author/content/estimation-demo/move', ['widgetId' => 'estimation-earth-circumference', 'direction' => 'up'])->assertOk();
        $this->op('/author/content/estimation-demo/publish')->assertOk()->assertExactJson(['ok' => true]);
        $this->op('/author/content/estimation-demo/remove', ['widgetId' => 'estimation-earth-circumference'])->assertOk();
        $this->op('/author/content/estimation-demo/publish')->assertOk()->assertExactJson(['ok' => true]);

        $this->assertSame($before, $tables(), 'every learner, event and incident row is byte-identical');
        $this->assertSame($learnerA, session('grout.learner_key'));

        $html = $this->get('/operator/content/estimation-demo')->assertOk()->getContent();
        preg_match_all('/<tr data-removed-widget>(.*?)<\/tr>/s', $html, $removed);
        $this->assertCount(1, $removed[1]);
        $this->assertStringContainsString('estimation-earth-circumference', $removed[1][0]);
        $text = self::text($removed[1][0]);
        $this->assertStringContainsString('no longer in this content', $text);
        $this->assertStringContainsString('kept, not deleted', $text);
        $this->assertStringContainsString('whole-attempt total', $text);
        $this->assertSame(1, substr_count($html, 'data-removed-widget'), 'a widget still in the content carries no marker');

        $this->useGroutBearer('estimation-demo', session('grout.learner_key'));
        $this->get('/grout/state/estimation-demo/estimation-earth-circumference')->assertNotFound();
    }

    #[Test]
    public function a_fault_after_the_update_leaves_both_columns_unchanged_for_every_list_operation(): void
    {
        [$publicId, $a, $b] = $this->threeWidgets();
        $before = self::columns($publicId);
        ContentInstance::saved(fn () => throw new RuntimeException('fault after the UPDATE'));

        foreach ([
            ['move', ['widgetId' => $b, 'direction' => 'up']],
            ['duplicate', ['widgetId' => $a]],
            ['rename', ['widgetId' => $a, 'newWidgetId' => 'renamed-id']],
            ['remove', ['widgetId' => $a]],
            ['discard', []],
        ] as [$op, $body]) {
            $response = $this->op("/author/content/{$publicId}/{$op}", $body);
            $this->assertGreaterThanOrEqual(500, $response->getStatusCode(), $op);
        }

        $this->assertSame($before, self::columns($publicId));
    }

    #[Test]
    public function every_new_route_is_gated_and_needs_a_csrf_token(): void
    {
        [$publicId, $a] = $this->threeWidgets();
        $before = self::columns($publicId);
        $ops = [
            'move' => '{"widgetId":"'.$a.'","direction":"down"}',
            'duplicate' => '{"widgetId":"'.$a.'"}',
            'rename' => '{"widgetId":"'.$a.'","newWidgetId":"x-name"}',
            'remove' => '{"widgetId":"'.$a.'"}',
            'discard' => '{}',
        ];

        foreach ([false, 'true'] as $value) {
            config(['grout.authoring.enabled' => $value]);
            foreach ($ops as $op => $raw) {
                $this->postRaw("/author/content/{$publicId}/{$op}", $raw)->assertNotFound();
            }
        }
        config(['grout.authoring.enabled' => true]);

        $this->enforceCsrf();
        foreach ($ops as $op => $raw) {
            $this->postRaw("/author/content/{$publicId}/{$op}", $raw)->assertStatus(419);
            $this->postRaw("/author/content/{$publicId}/{$op}", $raw, ['HTTP_SEC_FETCH_SITE' => 'cross-site'])->assertStatus(419);
        }

        $this->assertSame($before, self::columns($publicId));
    }

    #[Test]
    public function the_compose_page_offers_each_operation_with_names_that_say_which_widget(): void
    {
        [$publicId, $a, $b, $c] = $this->threeWidgets();

        $html = $this->get("/author/content/{$publicId}")->assertOk()->getContent();

        preg_match_all('/<li data-widget-id="([^"]+)">(.*?)<\/li>\s*(?=<li data-widget-id|<\/ol>)/s', $html, $items, PREG_SET_ORDER);
        $this->assertCount(3, $items);
        [$first, $middle, $last] = array_map(fn ($m) => self::text($m[2]), $items);
        $this->assertStringNotContainsString('Move up', $first, 'no Move up on the first');
        $this->assertStringContainsString("Move down {$a}", $first);
        $this->assertStringContainsString("Move up {$b}", $middle);
        $this->assertStringContainsString("Move down {$b}", $middle);
        $this->assertStringNotContainsString('Move down', $last, 'no Move down on the last');
        $this->assertStringContainsString("Duplicate {$c}", $last);
        $this->assertStringContainsString("Remove {$c}", $last);
        $this->assertStringContainsString("Rename {$c}", $last);
        $this->assertStringContainsString('will no longer be found', $last);
        $this->assertStringContainsString('listed on the operator page', $last);
        $this->assertStringContainsString('0 learners have stored state for this widget', $last);
        $this->assertStringContainsString('data-op="discard"', $html);
    }

    // ---------------------------------------------------------------------------------------

    /** @return array{0: string, 1: string, 2: string, 3: string} content, then three widget ids in order */
    private function threeWidgets(): array
    {
        $publicId = $this->createContent();

        return [
            $publicId,
            $this->addWidget($publicId, self::ESTIMATE, 'First'),
            $this->addWidget($publicId, self::ESTIMATE, 'Second'),
            $this->addWidget($publicId, self::ESTIMATE, 'Third'),
        ];
    }

    /** A draft holding a container with two slotted children. */
    private function containerFixture(): string
    {
        $publicId = $this->createContent('Unit steps');
        self::setDraft($publicId, [
            [
                'widgetId' => 'steps-abcd',
                'module' => self::CONTAINER,
                'config' => new \stdClass,
                'configVersion' => 1,
                'slots' => [
                    (object) ['slotId' => 'one', 'childWidgetId' => 'gas-abcd', 'label' => 'Pick the gas'],
                    (object) ['slotId' => 'two', 'childWidgetId' => 'hours-abcd', 'label' => 'Estimate it'],
                ],
                'aggregationPolicy' => 'mean',
                'unattemptedChildPolicy' => 'count-as-zero',
                'gates' => [(object) ['slotId' => 'two', 'observedSlotId' => 'one', 'aspect' => 'responded', 'equals' => true]],
            ],
            ['widgetId' => 'gas-abcd', 'module' => self::ESTIMATE, 'config' => new \stdClass, 'configVersion' => 1],
            ['widgetId' => 'hours-abcd', 'module' => self::ESTIMATE, 'config' => new \stdClass, 'configVersion' => 1],
        ]);

        return $publicId;
    }

    /** State, events and incidents for two learners on estimation-demo; the session is learner A. */
    private function seedLearnerRows(): void
    {
        $content = ContentInstance::where('public_id', 'estimation-demo')->sole();
        foreach (['estimation-seconds-per-day', 'estimation-earth-circumference'] as $widget) {
            DB::table('learner_states')->insert([
                'learner_key' => str_repeat('b', 32), 'content_instance_id' => $content->id, 'widget_id' => $widget,
                'value' => '{"b":true}', 'created_at' => '2026-09-28 10:00:00', 'updated_at' => '2026-09-28 10:00:00',
            ]);
            DB::table('learning_events')->insert([
                'learner_key' => str_repeat('b', 32), 'content_instance_id' => $content->id, 'widget_id' => $widget,
                'verb' => 'item.responded', 'event' => '{"verb":"item.responded","payload":{}}', 'created_at' => '2026-09-28 10:00:00',
            ]);
            DB::table('state_incidents')->insert([
                'learner_key' => str_repeat('b', 32), 'content_instance_id' => $content->id, 'widget_id' => $widget,
                'kind' => 'discarded', 'reason' => 'unknown-version', 'created_at' => '2026-09-28 10:00:00',
            ]);
        }

        $this->useGroutBearer('estimation-demo', session('grout.learner_key'));
        $server = ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'];
        $this->call('PUT', '/grout/state/estimation-demo/estimation-earth-circumference', [], [], [], $server, '{"value":{"a":1}}')->assertExactJson(['ok' => true]);
        $this->call('PUT', '/grout/state/estimation-demo/estimation-seconds-per-day', [], [], [], $server, '{"value":{"a":2}}')->assertExactJson(['ok' => true]);
        $this->call('POST', '/grout/events', [], [], [], $server, '{"contentInstanceId":"estimation-demo","widgetId":"estimation-earth-circumference","event":{"verb":"attempt.started","payload":{}}}')->assertNoContent();
    }
}
