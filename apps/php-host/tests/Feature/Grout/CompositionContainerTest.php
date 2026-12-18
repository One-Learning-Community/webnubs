<?php

namespace Tests\Feature\Grout;

use Database\Seeders\ConformanceContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Tests\Feature\Grout\Concerns\ComposesContent;
use Tests\TestCase;

/**
 * Containers (quick task 260928-g4h, Task 3): adding one from a slot-bearing module with both
 * policies chosen, then editing its slots, policies and gates. Every §11 rule and ENVELOPE-032's
 * label is refused server-side on every write, with its rule and nothing written (closing F-31
 * for composed content).
 */
class CompositionContainerTest extends TestCase
{
    use ComposesContent;
    use RefreshDatabase;

    private const ESTIMATE = 'widgets/webnubs-estimate.js';

    private const MCQ = 'widgets/webnubs-widget-mcq.js';

    private const CONTAINER = 'widgets/webnubs-widget-container.js';

    private const POLICIES = ['aggregationPolicy' => 'mean', 'unattemptedChildPolicy' => 'count-as-zero'];

    protected function setUp(): void
    {
        parent::setUp();

        $this->setUpAuthoring();
        $this->authorWorld();
        $this->attachElementManifest($this->modules[self::CONTAINER], 'container');
        $this->attachElementManifest($this->modules[self::MCQ], 'mcq');
    }

    protected function tearDown(): void
    {
        $this->tearDownAuthoring();

        parent::tearDown();
    }

    // Adding a container --------------------------------------------------------------------

    #[Test]
    public function a_container_is_added_with_both_authored_policies_no_slots_yet_and_no_gates(): void
    {
        $publicId = $this->createContent();

        $id = $this->addWidget($publicId, self::CONTAINER, 'Unit steps', self::POLICIES);

        $this->assertMatchesRegularExpression('/^unit-steps-[a-z][a-z0-9]{3}$/', $id);
        $raw = json_decode(self::columns($publicId)['draft_widgets']);
        $this->assertSame(['widgetId', 'module', 'config', 'configVersion', 'slots', 'aggregationPolicy', 'unattemptedChildPolicy'], array_keys(get_object_vars($raw[0])));
        $this->assertSame([], $raw[0]->slots);
        $this->assertEquals(new \stdClass, $raw[0]->config);
        $this->assertSame('mean', $raw[0]->aggregationPolicy);
        $this->assertSame('count-as-zero', $raw[0]->unattemptedChildPolicy);
    }

    /** @return array<string, array{array<string, string>, string}> */
    public static function badPolicies(): array
    {
        return [
            'empty aggregation' => [['aggregationPolicy' => '', 'unattemptedChildPolicy' => 'count-as-zero'], 'ENVELOPE-033'],
            'missing aggregation' => [['unattemptedChildPolicy' => 'count-as-zero'], 'ENVELOPE-033'],
            'unknown aggregation' => [['aggregationPolicy' => 'median', 'unattemptedChildPolicy' => 'count-as-zero'], 'ENVELOPE-033'],
            'weighted' => [['aggregationPolicy' => 'weighted', 'unattemptedChildPolicy' => 'count-as-zero'], 'CONTAINER-008'],
            'empty unattempted' => [['aggregationPolicy' => 'mean', 'unattemptedChildPolicy' => ''], 'ENVELOPE-034'],
            'missing unattempted' => [['aggregationPolicy' => 'mean'], 'ENVELOPE-034'],
        ];
    }

    #[Test]
    #[DataProvider('badPolicies')]
    public function a_container_needs_both_policies_from_the_closed_sets_and_never_weighted(array $container, string $rule): void
    {
        $publicId = $this->createContent();

        $answer = self::answer($this->op("/author/content/{$publicId}/widgets", ['module' => self::CONTAINER, 'name' => 'Steps', 'container' => $container])->assertOk());

        $this->assertSame($rule, $answer->rule);
        $this->assertSame(['widgets' => '[]', 'draft_widgets' => '[]'], self::columns($publicId));
    }

    #[Test]
    public function only_a_module_whose_element_manifest_declares_a_slot_is_a_container(): void
    {
        $publicId = $this->createContent();

        foreach ([self::MCQ, self::ESTIMATE] as $module) {
            $answer = self::answer($this->op("/author/content/{$publicId}/widgets", ['module' => $module, 'name' => '', 'container' => self::POLICIES])->assertOk());
            $this->assertSame('host:not-a-container-module', $answer->rule, $module);
        }
        $leaf = self::answer($this->op("/author/content/{$publicId}/widgets", ['module' => self::CONTAINER, 'name' => ''])->assertOk());
        $this->assertSame('host:container-needs-policies', $leaf->rule);

        foreach (['{"module":"'.self::CONTAINER.'","name":"","container":{"aggregationPolicy":1,"unattemptedChildPolicy":"count-as-zero"}}',
            '{"module":"'.self::CONTAINER.'","name":"","container":{"aggregationPolicy":"mean","unattemptedChildPolicy":"count-as-zero","gates":[]}}',
            '{"module":"'.self::CONTAINER.'","name":"","container":[]}'] as $raw) {
            $this->postRaw("/author/content/{$publicId}/widgets", $raw)->assertStatus(422);
        }
        $this->assertSame(['widgets' => '[]', 'draft_widgets' => '[]'], self::columns($publicId));

        $html = $this->get("/author/content/{$publicId}")->assertOk()->getContent();
        preg_match('/<form data-op="add" data-container>(.*?)<\/form>/s', $html, $containerForm);
        $this->assertStringContainsString('value="'.self::CONTAINER.'"', $containerForm[1]);
        $this->assertStringNotContainsString('value="'.self::MCQ.'"', $containerForm[1]);
        preg_match('/<form data-op="add">(.*?)<\/form>/s', $html, $leafForm);
        $this->assertStringNotContainsString('value="'.self::CONTAINER.'"', $leafForm[1]);
    }

    // Editing a container -------------------------------------------------------------------

    #[Test]
    public function the_editor_replaces_slots_policies_and_gates_keeping_slot_ids_and_minting_new_ones_from_labels(): void
    {
        [$publicId, $steps, $gas] = $this->world();
        $free = 'x-free-abcd';

        $this->edit($publicId, $steps, [
            ['slotId' => 'kept', 'childWidgetId' => $gas, 'label' => 'Pick the gas'],
            ['childWidgetId' => $free, 'label' => 'Estimate it'],
        ], 'best-of', 'exclude-from-denominator', [])->assertOk()->assertExactJson(['ok' => true, 'focus' => $steps]);

        $entry = self::draft($publicId)[0];
        $this->assertSame('kept', $entry['slots'][0]->slotId);
        $this->assertMatchesRegularExpression('/^estimate-it-[a-z][a-z0-9]{3}$/', $entry['slots'][1]->slotId);
        $this->assertSame(['slotId', 'childWidgetId', 'label'], array_keys(get_object_vars($entry['slots'][1])));
        $this->assertSame('best-of', $entry['aggregationPolicy']);
        $this->assertSame('exclude-from-denominator', $entry['unattemptedChildPolicy']);
        $this->assertStringContainsString('"gates":[]', self::columns($publicId)['draft_widgets']);

        $slotTwo = $entry['slots'][1]->slotId;
        $this->edit($publicId, $steps, [
            ['slotId' => 'kept', 'childWidgetId' => $gas, 'label' => 'Pick the gas'],
            ['slotId' => $slotTwo, 'childWidgetId' => $free, 'label' => 'Estimate it'],
        ], 'mean', 'count-as-zero', [['slotId' => $slotTwo, 'observedSlotId' => 'kept', 'aspect' => 'responded', 'equals' => true]])->assertOk();

        $gates = self::draft($publicId)[0]['gates'];
        $this->assertEquals([(object) ['slotId' => $slotTwo, 'observedSlotId' => 'kept', 'aspect' => 'responded', 'equals' => true]], $gates);
    }

    /** @return array<string, array{\Closure(string, string, string, string): array, string}> */
    public static function refusedEdits(): array
    {
        $slot = fn (string $id, string $child, string $label = 'A step') => ['slotId' => $id, 'childWidgetId' => $child, 'label' => $label];

        return [
            'dangling child' => [fn ($s, $g, $h, $o) => [[$slot('a', 'ghost')], 'mean', 'count-as-zero', []], 'ENVELOPE-031'],
            'duplicate child' => [fn ($s, $g, $h, $o) => [[$slot('a', $g), $slot('b', $g)], 'mean', 'count-as-zero', []], 'ENVELOPE-040'],
            'duplicate slot id' => [fn ($s, $g, $h, $o) => [[$slot('a', $g), $slot('a', $h)], 'mean', 'count-as-zero', []], 'ENVELOPE-031'],
            'claimed by another container' => [fn ($s, $g, $h, $o) => [[$slot('a', $h)], 'mean', 'count-as-zero', []], 'ENVELOPE-040'],
            'claims itself' => [fn ($s, $g, $h, $o) => [[$slot('a', $s)], 'mean', 'count-as-zero', []], 'ENVELOPE-031'],
            'empty child id' => [fn ($s, $g, $h, $o) => [[$slot('a', '')], 'mean', 'count-as-zero', []], 'ENVELOPE-031'],
            'slots not a list' => [fn ($s, $g, $h, $o) => [(object) ['a' => $slot('a', $g)], 'mean', 'count-as-zero', []], 'ENVELOPE-031'],
            'missing label' => [fn ($s, $g, $h, $o) => [[['slotId' => 'a', 'childWidgetId' => $g]], 'mean', 'count-as-zero', []], 'ENVELOPE-032'],
            'empty label' => [fn ($s, $g, $h, $o) => [[$slot('a', $g, '')], 'mean', 'count-as-zero', []], 'ENVELOPE-032'],
            'whitespace label' => [fn ($s, $g, $h, $o) => [[$slot('a', $g, '   ')], 'mean', 'count-as-zero', []], 'ENVELOPE-032'],
            'control in label' => [fn ($s, $g, $h, $o) => [[$slot('a', $g, "Pick\u{0007}")], 'mean', 'count-as-zero', []], 'ENVELOPE-032'],
            'label not a string' => [fn ($s, $g, $h, $o) => [[['slotId' => 'a', 'childWidgetId' => $g, 'label' => 3]], 'mean', 'count-as-zero', []], 'ENVELOPE-032'],
            'unknown aggregation' => [fn ($s, $g, $h, $o) => [[$slot('a', $g)], 'median', 'count-as-zero', []], 'ENVELOPE-033'],
            'weighted' => [fn ($s, $g, $h, $o) => [[$slot('a', $g)], 'weighted', 'count-as-zero', []], 'CONTAINER-008'],
            'aggregation not a string' => [fn ($s, $g, $h, $o) => [[$slot('a', $g)], null, 'count-as-zero', []], 'ENVELOPE-033'],
            'unknown unattempted' => [fn ($s, $g, $h, $o) => [[$slot('a', $g)], 'mean', 'skip', []], 'ENVELOPE-034'],
            'gates not a list' => [fn ($s, $g, $h, $o) => [[$slot('a', $g)], 'mean', 'count-as-zero', (object) []], 'ENVELOPE-035'],
            'gate names a missing slot' => [fn ($s, $g, $h, $o) => [[$slot('a', $g)], 'mean', 'count-as-zero', [['slotId' => 'zz', 'observedSlotId' => 'a', 'aspect' => 'responded', 'equals' => true]]], 'ENVELOPE-035'],
            'gate observes a missing slot' => [fn ($s, $g, $h, $o) => [[$slot('a', $g)], 'mean', 'count-as-zero', [['slotId' => 'a', 'observedSlotId' => 'zz', 'aspect' => 'responded', 'equals' => true]]], 'ENVELOPE-035'],
            'unknown aspect' => [fn ($s, $g, $h, $o) => [[$slot('a', $g), $slot('b', 'x-free-abcd')], 'mean', 'count-as-zero', [['slotId' => 'b', 'observedSlotId' => 'a', 'aspect' => 'score', 'equals' => true]]], 'CONTAINER-028'],
            'equals not a boolean' => [fn ($s, $g, $h, $o) => [[$slot('a', $g), $slot('b', 'x-free-abcd')], 'mean', 'count-as-zero', [['slotId' => 'b', 'observedSlotId' => 'a', 'aspect' => 'responded', 'equals' => 'yes']]], 'ENVELOPE-035'],
            'gate observes itself' => [fn ($s, $g, $h, $o) => [[$slot('a', $g)], 'mean', 'count-as-zero', [['slotId' => 'a', 'observedSlotId' => 'a', 'aspect' => 'responded', 'equals' => true]]], 'ENVELOPE-035'],
            'two gates on one slot' => [fn ($s, $g, $h, $o) => [[$slot('a', $g), $slot('b', 'x-free-abcd')], 'mean', 'count-as-zero', [
                ['slotId' => 'b', 'observedSlotId' => 'a', 'aspect' => 'responded', 'equals' => true],
                ['slotId' => 'b', 'observedSlotId' => 'a', 'aspect' => 'complete', 'equals' => true],
            ]], 'ENVELOPE-035'],
            'a gate with an extra key' => [fn ($s, $g, $h, $o) => [[$slot('a', $g), $slot('b', 'x-free-abcd')], 'mean', 'count-as-zero', [['slotId' => 'b', 'observedSlotId' => 'a', 'aspect' => 'responded', 'equals' => true, 'not' => true]]], 'ENVELOPE-035'],
        ];
    }

    #[Test]
    public function a_container_can_hold_a_container(): void
    {
        [$publicId, $steps, $gas, , $other] = $this->world();

        $this->edit($publicId, $steps, [
            ['slotId' => 'quiz', 'childWidgetId' => $other, 'label' => 'Mini quiz'],
            ['slotId' => 'gas', 'childWidgetId' => $gas, 'label' => 'Pick the gas'],
        ])->assertOk()->assertJson(['ok' => true]);

        $this->assertSame($other, self::draft($publicId)[0]['slots'][0]->childWidgetId);
    }

    #[Test]
    public function containers_holding_one_another_are_refused_as_envelope_047(): void
    {
        [$publicId, $steps, , $hours, $other] = $this->world();
        $this->edit($publicId, $steps, [['slotId' => 'quiz', 'childWidgetId' => $other, 'label' => 'Mini quiz']])
            ->assertOk()->assertJson(['ok' => true]);
        $before = self::columns($publicId);

        $answer = self::answer($this->edit($publicId, $other, [
            ['slotId' => 'o', 'childWidgetId' => $hours, 'label' => 'Hours'],
            ['slotId' => 'back', 'childWidgetId' => $steps, 'label' => 'Back'],
        ])->assertOk());

        $this->assertFalse($answer->ok);
        $this->assertSame('ENVELOPE-047', $answer->rule, $answer->message);
        $this->assertSame($before, self::columns($publicId));
    }

    #[Test]
    #[DataProvider('refusedEdits')]
    public function every_structural_rule_is_refused_with_its_rule_and_nothing_written(\Closure $edit, string $rule): void
    {
        [$publicId, $steps, $gas, $hours, $other] = $this->world();
        $before = self::columns($publicId);
        [$slots, $aggregation, $unattempted, $gates] = $edit($steps, $gas, $hours, $other);

        $answer = self::answer($this->edit($publicId, $steps, $slots, $aggregation, $unattempted, $gates)->assertOk());

        $this->assertFalse($answer->ok);
        $this->assertSame($rule, $answer->rule, $answer->message);
        $this->assertNotSame('', $answer->message);
        $this->assertSame($before, self::columns($publicId));
    }

    #[Test]
    public function a_slot_member_carrying_a_position_or_an_extra_key_is_refused_naming_the_key(): void
    {
        [$publicId, $steps, $gas] = $this->world();
        $before = self::columns($publicId);

        foreach (['order' => 'ENVELOPE-027', 'colour' => 'ENVELOPE-028'] as $key => $named) {
            $answer = self::answer($this->edit($publicId, $steps, [['slotId' => 'a', 'childWidgetId' => $gas, 'label' => 'A', $key => 1]])->assertOk());
            $this->assertSame('ENVELOPE-028', $answer->rule);
            $this->assertStringContainsString($named, $answer->message);
            $this->assertStringContainsString("\"{$key}\"", $answer->message);
        }

        $this->assertSame($before, self::columns($publicId));
    }

    #[Test]
    public function the_editor_refuses_a_leaf_and_does_not_know_an_unknown_widget(): void
    {
        [$publicId, , $gas] = $this->world();

        $this->assertSame('host:not-a-container', self::answer($this->edit($publicId, $gas, [])->assertOk())->rule);
        $this->edit($publicId, 'nope', [])->assertNotFound();

        foreach (['{}', '{"widgetId":"x","slots":[],"aggregationPolicy":"mean","unattemptedChildPolicy":"count-as-zero"}',
            '{"widgetId":1,"slots":[],"aggregationPolicy":"mean","unattemptedChildPolicy":"count-as-zero","gates":[]}'] as $raw) {
            $this->putRaw("/author/content/{$publicId}/container", $raw)->assertStatus(422);
        }
    }

    #[Test]
    public function a_slotted_child_stays_unremovable_until_its_slot_goes_and_an_emptied_container_is_removable(): void
    {
        [$publicId, $steps, $gas] = $this->world();
        $this->edit($publicId, $steps, [['slotId' => 'a', 'childWidgetId' => $gas, 'label' => 'Pick the gas']])->assertOk();

        $this->assertSame('host:slotted-child', self::answer($this->op("/author/content/{$publicId}/remove", ['widgetId' => $gas]))->rule);
        $this->assertSame('host:container-not-empty', self::answer($this->op("/author/content/{$publicId}/remove", ['widgetId' => $steps]))->rule);

        $this->edit($publicId, $steps, [])->assertOk();
        $this->op("/author/content/{$publicId}/remove", ['widgetId' => $gas])->assertOk()->assertJson(['ok' => true]);
        $this->op("/author/content/{$publicId}/remove", ['widgetId' => $steps])->assertOk()->assertJson(['ok' => true]);
    }

    #[Test]
    public function the_container_route_is_gated_and_needs_a_csrf_token(): void
    {
        [$publicId, $steps] = $this->world();
        $before = self::columns($publicId);
        $raw = '{"widgetId":"'.$steps.'","slots":[],"aggregationPolicy":"mean","unattemptedChildPolicy":"count-as-zero","gates":[]}';

        foreach ([false, 'true'] as $value) {
            config(['grout.authoring.enabled' => $value]);
            $this->putRaw("/author/content/{$publicId}/container", $raw)->assertNotFound();
            $this->get("/author/content/{$publicId}/containers/{$steps}")->assertNotFound();
        }
        config(['grout.authoring.enabled' => true]);
        $this->enforceCsrf();
        $this->putRaw("/author/content/{$publicId}/container", $raw)->assertStatus(419);
        $this->putRaw("/author/content/{$publicId}/container", $raw, ['HTTP_SEC_FETCH_SITE' => 'cross-site'])->assertStatus(419);

        $this->assertSame($before, self::columns($publicId));
    }

    // The editor page -----------------------------------------------------------------------

    #[Test]
    public function the_container_editor_carries_the_compose_scripts_integrity(): void
    {
        [$publicId, $steps] = $this->world();
        $sri = 'sha384-'.base64_encode(hash_file('sha384', public_path('grout/compose.js'), true));
        $html = $this->get("/author/content/{$publicId}/containers/{$steps}")->assertOk()->getContent();
        $this->assertMatchesRegularExpression('#src="[^"]+/grout/compose\.js\?v=[0-9a-f]{16}" integrity="'.preg_quote($sri, '#').'"#', $html);
    }

    #[Test]
    public function the_editor_page_offers_the_contents_leaves_as_children_under_the_content_pages_csp(): void
    {
        [$publicId, $steps, $gas, $hours, $other] = $this->world();
        $this->edit($publicId, $steps, [['slotId' => 'a', 'childWidgetId' => $gas, 'label' => 'Pick the gas']])->assertOk();

        $page = $this->get("/author/content/{$publicId}/containers/{$steps}")->assertOk();

        $blank = fn (string $csp) => preg_replace("/'nonce-[^']+'/", "'nonce-X'", $csp);
        $this->assertSame($blank($this->get('/content/photosynthesis-demo')->headers->get('Content-Security-Policy')), $blank($page->headers->get('Content-Security-Policy')));
        $html = $page->getContent();
        preg_match_all('/<script\b([^>]*)>/', $html, $scripts);
        $this->assertCount(1, array_filter($scripts[1], fn ($a) => str_contains($a, 'type="module"')));
        $this->assertStringContainsString('<h1 id="container-heading" tabindex="-1">', $html);

        preg_match('/<template id="slot-template">(.*?)<\/template>/s', $html, $template);
        preg_match_all('/<option value="([^"]*)"/', $template[1], $options);
        $this->assertSame(['', $gas, $hours, 'x-free-abcd'], $options[1], 'leaves only: not this container, not another');
        $this->assertStringContainsString("in container {$other}", self::text($template[1]));
        $this->assertStringContainsString('value="Pick the gas"', $html);
        $this->assertStringContainsString('<input type="hidden" name="slotId" value="a">', $html);
        $this->assertStringContainsString('Choose', $html);
        foreach (['attempted', 'responded', 'complete'] as $aspect) {
            $this->assertStringContainsString("<option value=\"{$aspect}\"", $html);
        }
        $this->assertStringNotContainsString('value="weighted"', $html);

        $this->get("/author/content/{$publicId}/containers/{$gas}")->assertNotFound();
        $this->get("/author/content/{$publicId}/containers/nope")->assertNotFound();
    }

    #[Test]
    public function a_hostile_label_or_widget_id_is_escaped_in_text_attributes_and_options(): void
    {
        $hostile = '"><img src=x onerror=alert(1)>';
        $publicId = $this->createContent();
        self::setDraft($publicId, [
            ['widgetId' => 'steps-abcd', 'module' => self::CONTAINER, 'config' => new \stdClass, 'configVersion' => 1,
                'slots' => [(object) ['slotId' => 's1', 'childWidgetId' => "leaf{$hostile}", 'label' => "label{$hostile}"]],
                'aggregationPolicy' => 'mean', 'unattemptedChildPolicy' => 'count-as-zero'],
            ['widgetId' => "leaf{$hostile}", 'module' => self::ESTIMATE, 'config' => new \stdClass, 'configVersion' => 1],
        ]);

        foreach (["/author/content/{$publicId}/containers/steps-abcd", "/author/content/{$publicId}"] as $uri) {
            $html = $this->get($uri)->assertOk()->getContent();
            $this->assertStringNotContainsString('<img src=x', $html, $uri);
            $this->assertStringContainsString('&quot;&gt;&lt;img src=x onerror=alert(1)&gt;', $html, $uri);
        }
    }

    #[Test]
    public function the_compose_page_shows_containers_and_where_each_child_is_placed(): void
    {
        [$publicId, $steps, $gas] = $this->world();
        $this->edit($publicId, $steps, [['slotId' => 'a', 'childWidgetId' => $gas, 'label' => 'Pick the gas']])->assertOk();

        $html = $this->get("/author/content/{$publicId}")->assertOk()->getContent();
        $text = self::text($html);

        $this->assertStringContainsString('href="'.route('author.container', ['content' => $publicId, 'widget' => $steps]).'"', $html);
        $this->assertStringContainsString('1 slot', $text);
        $this->assertStringContainsString("In container {$steps}, slot \"Pick the gas\" (its position in this list does not change where it appears)", $text);
    }

    // The content page and the seeded demos --------------------------------------------------

    #[Test]
    public function the_content_page_links_composition_only_when_authoring_is_enabled_and_reads_the_authoring_copy(): void
    {
        $this->addWidget('estimation-demo', self::MCQ, 'Pending question');

        $html = $this->get('/content/estimation-demo')->assertOk()->getContent();
        preg_match('/<nav aria-label="Author this content">\s*<ul>\s*<li>(.*?)<\/li>/s', $html, $first);
        $this->assertStringContainsString('href="'.route('author.compose', 'estimation-demo').'"', $first[1]);
        $this->assertStringContainsString('Compose this content (unauthenticated, local)', $first[1]);
        $this->assertStringContainsString('Edit pending-question-', $html, 'the author links read the authoring copy');

        config(['grout.authoring.enabled' => false]);
        $this->assertStringNotContainsString('/author/', $this->get('/content/estimation-demo')->assertOk()->getContent());
    }

    #[Test]
    public function the_seeded_container_passes_every_host_rule_and_republishes_byte_identically(): void
    {
        $before = self::columns('unit-review');
        $data = fn () => preg_match('/<script type="application\/json" data-grout-data>(.*?)<\/script>/s', $this->get('/content/unit-review')->assertOk()->getContent(), $m) === 1 ? preg_replace('/"token":"grt_[A-Za-z0-9_-]{43}"/', '"token":"grt_masked"', $m[1]) : null;
        $page = $data();

        $this->op('/author/content/unit-review/move', ['widgetId' => 'unit-review-oxygen', 'direction' => 'down'])->assertOk()->assertJson(['ok' => true]);
        $this->op('/author/content/unit-review/move', ['widgetId' => 'unit-review-oxygen', 'direction' => 'up'])->assertOk()->assertJson(['ok' => true]);
        $this->op('/author/content/unit-review/publish')->assertOk()->assertExactJson(['ok' => true]);

        $this->assertSame(['widgets' => $before['widgets'], 'draft_widgets' => null], self::columns('unit-review'));
        $this->assertSame($page, $data());
    }

    #[Test]
    public function conformance_content_has_no_container_editor(): void
    {
        config(['grout.conformance.enabled' => true]);
        $this->seed(ConformanceContentSeeder::class);

        $this->get('/author/content/grout-conformance-channel/containers/grout-host-probe')->assertNotFound();
        $this->putRaw('/author/content/grout-conformance-channel/container', '{"widgetId":"grout-host-probe","slots":[],"aggregationPolicy":"mean","unattemptedChildPolicy":"count-as-zero","gates":[]}')->assertNotFound();
    }

    // ---------------------------------------------------------------------------------------

    /**
     * A draft with an empty container, two leaves, and a second container already holding the
     * second leaf.
     *
     * @return array{0: string, 1: string, 2: string, 3: string, 4: string} content, container, leaf, claimed leaf, other container
     */
    private function world(): array
    {
        $publicId = $this->createContent('Unit steps');
        $steps = $this->addWidget($publicId, self::CONTAINER, 'Steps', self::POLICIES);
        $gas = $this->addWidget($publicId, self::ESTIMATE, 'Gas');
        $hours = $this->addWidget($publicId, self::ESTIMATE, 'Hours');
        $other = $this->addWidget($publicId, self::CONTAINER, 'Other', self::POLICIES);
        $this->edit($publicId, $other, [['slotId' => 'o', 'childWidgetId' => $hours, 'label' => 'Hours']])->assertOk()->assertJson(['ok' => true]);
        $this->addWidget($publicId, self::ESTIMATE, 'Free');
        // A leaf with a fixed id the refusal cases can name.
        $draft = self::draft($publicId);
        $draft[4]['widgetId'] = 'x-free-abcd';
        self::setDraft($publicId, $draft);

        return [$publicId, $steps, $gas, $hours, $other];
    }

    private function edit(string $publicId, string $widgetId, mixed $slots, mixed $aggregation = 'mean', mixed $unattempted = 'count-as-zero', mixed $gates = [])
    {
        return $this->putRaw("/author/content/{$publicId}/container", json_encode([
            'widgetId' => $widgetId,
            'slots' => $slots,
            'aggregationPolicy' => $aggregation,
            'unattemptedChildPolicy' => $unattempted,
            'gates' => $gates,
        ], self::JSON_FLAGS | JSON_THROW_ON_ERROR));
    }
}
