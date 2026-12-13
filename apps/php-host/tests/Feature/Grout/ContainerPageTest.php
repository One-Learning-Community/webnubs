<?php

namespace Tests\Feature\Grout;

use App\Models\ContentInstance;
use Database\Seeders\DemoContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use stdClass;
use Tests\Feature\Grout\Concerns\InstallsSampleModules;
use Tests\TestCase;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * The unit-review page: a container entry's §11 keys reach the viewer exactly as stored.
 *
 * Every decode here is OBJECT mode. The assoc decode the older page tests use turns `{}` into
 * `[]`, which is precisely the distinction these tests exist to hold, so it would pass a host
 * that broke it.
 *
 * The host checks none of ENVELOPE-031..035. Malformed structure is forwarded unchanged and
 * the page answers 200: the reference viewer refuses it at the container's own place (D-02).
 */
class ContainerPageTest extends TestCase
{
    use InstallsSampleModules;
    use RefreshDatabase;

    private const CONTAINER_KEYS = ['slots', 'aggregationPolicy', 'unattemptedChildPolicy', 'gates'];

    private const FLAGS = JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR;

    private const CONTAINER = 'unit-review-steps';

    private const CHILDREN = ['unit-review-oxygen', 'unit-review-hours-per-week', 'unit-review-reflection'];

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(DemoContentSeeder::class);
    }

    #[Test]
    public function the_container_keys_are_forwarded_value_exactly(): void
    {
        $this->installSampleModules();

        $page = $this->entryById($this->pageWidgets('unit-review'), self::CONTAINER);
        $stored = $this->entryById($this->storedWidgets('unit-review'), self::CONTAINER);

        foreach (self::CONTAINER_KEYS as $key) {
            $this->assertTrue(property_exists($stored, $key), "the seed carries {$key}");
            $this->assertTrue(property_exists($page, $key), "the page carries {$key}");
            $this->assertSame(
                json_encode($stored->{$key}, self::FLAGS),
                json_encode($page->{$key}, self::FLAGS),
                "{$key} is forwarded value-exactly",
            );
        }

        $this->assertSame('mean', $page->aggregationPolicy);
        $this->assertSame('count-as-zero', $page->unattemptedChildPolicy);
        $this->assertSame(['check', 'estimate', 'reflect'], array_map(fn (stdClass $s) => $s->slotId, $page->slots));
        $this->assertSame(self::CHILDREN, array_map(fn (stdClass $s) => $s->childWidgetId, $page->slots));
        $this->assertSame(
            '[{"slotId":"reflect","observedSlotId":"estimate","aspect":"responded","equals":true}]',
            json_encode($page->gates, self::FLAGS),
        );
        $this->assertSame('{}', json_encode($page->config, self::FLAGS), 'the container config stays a JSON object');
    }

    #[Test]
    public function leaf_entries_carry_none_of_the_container_keys(): void
    {
        $this->installSampleModules();

        $unitReview = $this->pageWidgets('unit-review');
        $this->assertSame(
            [self::CONTAINER, ...self::CHILDREN],
            array_map(fn (stdClass $w) => $w->widgetId, $unitReview),
        );

        $leaves = [
            ...array_map(fn (string $id) => $this->entryById($unitReview, $id), self::CHILDREN),
            ...$this->pageWidgets('estimation-demo'),
        ];
        $this->assertCount(5, $leaves);

        foreach ($leaves as $leaf) {
            $this->assertSame(['widgetId', 'module', 'config', 'configVersion'], array_keys(get_object_vars($leaf)), $leaf->widgetId);
            foreach (self::CONTAINER_KEYS as $key) {
                $this->assertFalse(property_exists($leaf, $key), "{$leaf->widgetId} gained {$key}");
            }
        }
    }

    #[Test]
    public function an_empty_slot_list_stays_a_list_and_an_absent_gates_is_not_invented(): void
    {
        $this->installSampleModules();
        $this->mutateContainer(function (array $container): array {
            $container['slots'] = [];
            unset($container['gates']);

            return $container;
        });

        $page = $this->entryById($this->pageWidgets('unit-review'), self::CONTAINER);

        $this->assertTrue(property_exists($page, 'slots'));
        $this->assertSame([], $page->slots);
        $this->assertFalse(property_exists($page, 'gates'));
        $this->assertSame(
            ['widgetId', 'module', 'config', 'configVersion', 'slots', 'aggregationPolicy', 'unattemptedChildPolicy'],
            array_keys(get_object_vars($page)),
        );
    }

    #[Test]
    public function a_present_null_is_forwarded_as_null(): void
    {
        $this->installSampleModules();
        $this->mutateContainer(function (array $container): array {
            $container['gates'] = null;

            return $container;
        });

        $page = $this->entryById($this->pageWidgets('unit-review'), self::CONTAINER);

        $this->assertTrue(property_exists($page, 'gates'));
        $this->assertNull($page->gates);
    }

    /** @return array<string, array{int, string}> slot index => new childWidgetId */
    public static function malformedSlots(): array
    {
        return [
            'dangling' => [1, 'no-such-widget'],
            'duplicate' => [2, 'unit-review-oxygen'],
        ];
    }

    #[Test]
    #[DataProvider('malformedSlots')]
    public function malformed_slots_are_forwarded_unchanged_for_the_viewer_to_refuse(int $index, string $childWidgetId): void
    {
        $this->installSampleModules();
        $this->mutateContainer(function (array $container) use ($index, $childWidgetId): array {
            $container['slots'][$index]->childWidgetId = $childWidgetId;

            return $container;
        });

        $page = $this->entryById($this->pageWidgets('unit-review'), self::CONTAINER);
        $stored = $this->entryById($this->storedWidgets('unit-review'), self::CONTAINER);

        $this->assertSame($childWidgetId, $page->slots[$index]->childWidgetId);
        $this->assertSame(json_encode($stored->slots, self::FLAGS), json_encode($page->slots, self::FLAGS));
    }

    #[Test]
    public function a_slot_label_cannot_close_the_script_element(): void
    {
        $this->installSampleModules();
        $hostile = '</script><script>alert(1)</script>';
        $this->mutateContainer(function (array $container) use ($hostile): array {
            $container['slots'][0]->label = $hostile;

            return $container;
        });

        $response = $this->get('/content/unit-review')->assertOk();
        $response->assertDontSee($hostile, escape: false);

        $page = $this->entryById($this->bootJson($response->getContent())->content->widgets, self::CONTAINER);
        $this->assertSame($hostile, $page->slots[0]->label);
    }

    #[Test]
    public function every_module_carries_its_installed_integrity(): void
    {
        $installed = $this->installSampleModules();

        $boot = $this->bootJson($this->get('/content/unit-review')->assertOk()->getContent());
        $stored = $this->storedWidgets('unit-review');

        $this->assertCount(4, $boot->content->widgets);
        foreach ($boot->content->widgets as $i => $entry) {
            $row = $installed[$stored[$i]->module];
            $this->assertSame($stored[$i]->widgetId, $entry->widgetId);
            $this->assertSame((string) $row->integrity, $entry->module->integrity);
            $this->assertSame('./'.$row->served_path, $entry->module->path);
            $this->assertTrue(property_exists($boot->manifest, (string) $row->integrity), $stored[$i]->module);
        }
    }

    #[Test]
    public function an_uninstalled_child_is_refused_in_the_placement_as_escaped_text(): void
    {
        $this->installSampleModules();
        InstalledModule::where('path', 'widgets/webnubs-widget-short-answer.js')->delete();

        $response = $this->get('/content/unit-review')->assertOk();
        $response->assertSee('webnubs:install');
        $this->assertStringNotContainsString('data-grout-data', $response->getContent());

        $hostile = '<img src=x onerror=alert(1)>';
        $content = ContentInstance::where('public_id', 'unit-review')->firstOrFail();
        $widgets = $content->widgets;
        // The entry the refusal names (the first one whose module is gone) carries the hostile id.
        $widgets[array_search('unit-review-reflection', array_column($widgets, 'widgetId'), true)]['widgetId'] = $hostile;
        $content->update(['widgets' => $widgets]);
        // A second request in one test shares the container: drop the first one's page data.
        $this->app->forgetScopedInstances();

        $response = $this->get('/content/unit-review')->assertOk();
        $response->assertSee('webnubs:install');
        $response->assertDontSee($hostile, escape: false);
        $response->assertSee($hostile);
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

    /** @return list<stdClass> the page's grout-data widget entries, object mode */
    private function pageWidgets(string $publicId): array
    {
        return $this->bootJson($this->get('/content/'.$publicId)->assertOk()->getContent())->content->widgets;
    }

    /** @return list<stdClass> the stored column, object mode */
    private function storedWidgets(string $publicId): array
    {
        $raw = ContentInstance::where('public_id', $publicId)->firstOrFail()->getRawOriginal('widgets');

        return json_decode($raw, false, 512, JSON_THROW_ON_ERROR);
    }

    /** @param list<stdClass> $widgets */
    private function entryById(array $widgets, string $widgetId): stdClass
    {
        foreach ($widgets as $widget) {
            if ($widget->widgetId === $widgetId) {
                return $widget;
            }
        }

        $this->fail("no entry {$widgetId}");
    }

    private function bootJson(string $html): stdClass
    {
        $this->assertSame(1, preg_match('/<script type="application\/json" data-grout-data>(.*?)<\/script>/s', $html, $m));

        return json_decode($m[1], false, 512, JSON_THROW_ON_ERROR);
    }
}
