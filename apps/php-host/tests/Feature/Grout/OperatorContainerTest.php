<?php

namespace Tests\Feature\Grout;

use App\Models\ContentInstance;
use Database\Seeders\DemoContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\Test;
use stdClass;
use Tests\Feature\Grout\Concerns\InstallsSampleModules;
use Tests\Feature\Grout\Concerns\SendsGroutBearer;
use Tests\TestCase;
use WebNubs\Laravel\Delivery\Models\LearnerState;

/**
 * The operator page for a container: the children's state stays under their own widgetIds
 * (CONTAINER-023), and the page lists each container's structure and says what the host
 * never receives. State is seeded through the real endpoints, as in OperatorPageTest.
 */
class OperatorContainerTest extends TestCase
{
    use InstallsSampleModules;
    use RefreshDatabase;
    use SendsGroutBearer;

    private const PAGE = '/operator/content/unit-review';

    private const CONTAINER = 'unit-review-steps';

    private const CHILDREN = ['unit-review-oxygen', 'unit-review-hours-per-week', 'unit-review-reflection'];

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(DemoContentSeeder::class);
        $this->installSampleModules();
        $this->useGroutBearer('unit-review');
    }

    #[Test]
    public function the_childrens_state_is_listed_under_their_own_ids_with_the_containers_structure(): void
    {
        $this->putState('unit-review-oxygen', '{"value":{"selected":["oxygen"],"attempts":1}}');
        $this->putState('unit-review-hours-per-week', '{"value":{"stateVersion":1,"payload":{"response":"168","judgement":"correct"}}}');
        $this->putState('unit-review-reflection', '{"value":{"response":"I multiplied 24 by 7."}}');
        $this->postEvent('unit-review-hours-per-week', 'item.responded');

        $response = $this->get(self::PAGE)->assertOk();
        $html = $response->getContent();

        $learnerState = $this->section($html, 'Learner state');
        foreach (self::CHILDREN as $child) {
            $this->assertStringContainsString("<td>{$child}</td>", $learnerState);
        }
        $this->assertStringNotContainsString(self::CONTAINER, $learnerState, 'the container stores nothing');
        $this->assertSame(0, LearnerState::where('widget_id', self::CONTAINER)->count());

        $containers = $this->section($html, 'Containers');
        $this->assertStringContainsString(self::CONTAINER, $containers);

        $slots = [
            ['check', 'Which gas plants release', 'unit-review-oxygen'],
            ['estimate', 'Hours in a week', 'unit-review-hours-per-week'],
            ['reflect', 'How you estimated', 'unit-review-reflection'],
        ];
        foreach ($slots as [$slotId, $label, $child]) {
            $bytes = strlen(LearnerState::where('widget_id', $child)->sole()->value);
            $this->assertStringContainsString(
                "<tr data-slot-row><td>{$slotId}</td><td>{$label}</td><td>{$child}</td><td data-child-bytes=\"{$bytes}\">{$bytes} bytes</td></tr>",
                $containers,
            );
            $response->assertSee('data-value-bytes="'.$bytes.'"', escape: false);
        }

        $this->assertStringContainsString('mean', $containers);
        $this->assertStringContainsString('count-as-zero', $containers);
        $response->assertSee('[{"slotId":"reflect","observedSlotId":"estimate","aspect":"responded","equals":true}]');
        $response->assertSeeText('The container stores no learner state of its own (CONTAINER-022).');
        $response->assertSeeText('The viewer computes the container\'s aggregate in the learner\'s browser and reports it to this host');
        $response->assertSeeText('Reported result: nothing reported yet.');

        $this->assertStringContainsString('unit-review-hours-per-week', $this->section($html, 'Events (last 50, newest first)'));
    }

    #[Test]
    public function a_child_with_nothing_stored_says_so(): void
    {
        $this->putState('unit-review-oxygen', '{"value":{"selected":["co2"],"attempts":1}}');

        $containers = $this->section($this->get(self::PAGE)->assertOk()->getContent(), 'Containers');

        $this->assertStringContainsString('<td>unit-review-reflection</td><td>nothing stored</td>', $containers);
    }

    #[Test]
    public function author_values_are_escaped(): void
    {
        $hostile = '<b onmouseover=alert(1)>x</b>';
        $this->mutateContainer(function (array $container) use ($hostile): array {
            $container['slots'][0]->label = $hostile;
            $container['aggregationPolicy'] = '<i>mean</i>';
            $container['gates'][0]->slotId = '<script>alert(2)</script>';

            return $container;
        });

        $this->get(self::PAGE)
            ->assertOk()
            ->assertDontSee($hostile, escape: false)
            ->assertSee($hostile)
            ->assertDontSee('<i>mean</i>', escape: false)
            ->assertDontSee('<script>alert(2)</script>', escape: false);
    }

    #[Test]
    public function malformed_slot_members_are_shown_as_absent_values(): void
    {
        $this->mutateContainer(function (array $container): array {
            $noChild = new stdClass;
            $noChild->slotId = 'orphan';
            $noChild->label = 'No child named';
            $container['slots'] = ['just-a-string', $noChild, 42];
            $container['unattemptedChildPolicy'] = ['not', 'a', 'string'];
            unset($container['gates']);

            return $container;
        });

        $response = $this->get(self::PAGE)->assertOk();
        $containers = $this->section($response->getContent(), 'Containers');

        $this->assertSame(3, substr_count($containers, 'data-slot-row'));
        $this->assertStringContainsString('<tr data-slot-row><td>—</td><td>—</td><td>—</td><td>—</td></tr>', $containers);
        $this->assertStringContainsString('<tr data-slot-row><td>orphan</td><td>No child named</td><td>—</td><td>—</td></tr>', $containers);
        $response->assertSee('["not","a","string"]');
        $this->assertStringContainsString('Gates: none', strip_tags($containers));
    }

    #[Test]
    public function a_page_with_no_container_has_no_containers_section(): void
    {
        $this->get('/operator/content/estimation-demo')
            ->assertOk()
            ->assertDontSee('<h2>Containers</h2>', escape: false);

        $this->get(self::PAGE)
            ->assertOk()
            ->assertSee('<h2>Containers</h2>', escape: false);
    }

    #[Test]
    public function the_containers_reported_result_is_shown(): void
    {
        $this->putResult(['state' => 'scored', 'value' => 0.75], false, ['attempted' => true, 'responded' => true, 'complete' => false]);

        $containers = $this->section($this->get(self::PAGE)->assertOk()->getContent(), 'Containers');
        $this->assertStringContainsString('data-reported-score="0.75"', $containers);
        $this->assertStringContainsString('Reported result: 75%', $containers);
        $this->assertStringContainsString('attempted yes, responded yes, complete no', $containers);
    }

    #[Test]
    public function an_absent_reported_score_says_absent_and_never_zero(): void
    {
        $this->putResult(['state' => 'absent'], true, ['attempted' => true, 'responded' => false, 'complete' => true]);

        $containers = $this->section($this->get(self::PAGE)->assertOk()->getContent(), 'Containers');
        $this->assertStringContainsString('Reported result: absent, ungradable', $containers);
        $this->assertStringNotContainsString('0%', $containers);
    }

    #[Test]
    public function the_viewers_record_is_counted_in_the_learner_state_section(): void
    {
        $record = '{"recordVersion":1,"observed":{}}';
        $this->call('PUT', '/grout/host-record/unit-review', [], [], [], $this->jsonServer(), '{"value":'.$record.'}')
            ->assertExactJson(['ok' => true]);

        $state = $this->section($this->get(self::PAGE)->assertOk()->getContent(), 'Learner state');
        $this->assertStringContainsString('data-host-record-bytes="'.strlen($record).'"', $state);
    }

    /** The HTML between `<h2>{$heading}</h2>` and the next `<h2>`. */
    private function section(string $html, string $heading): string
    {
        $start = strpos($html, '<h2>'.e($heading).'</h2>');
        $this->assertNotFalse($start, "no section {$heading}");
        $end = strpos($html, '<h2>', $start + 4);

        return substr($html, $start, $end === false ? null : $end - $start);
    }

    /** @param callable(array<string, mixed>): array<string, mixed> $edit */
    private function mutateContainer(callable $edit): void
    {
        $content = ContentInstance::where('public_id', 'unit-review')->firstOrFail();
        $widgets = $content->widgets;
        $this->assertSame(self::CONTAINER, $widgets[0]['widgetId']);
        $widgets[0] = $edit($widgets[0]);
        $content->update(['widgets' => $widgets]);
    }

    /** @param array<string, mixed> $score @param array<string, bool> $aspects */
    private function putResult(array $score, bool $ungradable, array $aspects): void
    {
        $this->call('PUT', '/grout/result/unit-review', [], [], [], $this->jsonServer(), json_encode([
            'widgetId' => self::CONTAINER,
            'score' => $score,
            'ungradable' => $ungradable,
            'aspects' => $aspects,
        ]))->assertExactJson(['ok' => true]);
    }

        private function putState(string $widgetId, string $raw): void
    {
        $this->call('PUT', '/grout/state/unit-review/'.$widgetId, [], [], [], $this->jsonServer(), $raw)
            ->assertExactJson(['ok' => true]);
    }

    private function postEvent(string $widgetId, string $verb): TestResponse
    {
        return $this->call('POST', '/grout/events', [], [], [], $this->jsonServer(), json_encode([
            'contentInstanceId' => 'unit-review',
            'widgetId' => $widgetId,
            'event' => ['verb' => $verb, 'payload' => new stdClass],
        ]))->assertNoContent();
    }

    /** @return array<string, string> */
    private function jsonServer(): array
    {
        return ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'];
    }
}
