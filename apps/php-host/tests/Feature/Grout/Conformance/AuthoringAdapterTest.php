<?php

namespace Tests\Feature\Grout\Conformance;

use App\Grout\Authoring\ContentCheck;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Component\Process\ExecutableFinder;
use Tests\TestCase;
use WebNubs\Laravel\Validation\NeedsAttention;
use WebNubs\Laravel\Validation\Settings\SettingsCheck;

/**
 * `grout:conformance:authoring` (D-06): the author page's open (MigrationRunner), its
 * needs-attention derivation (ContentCheck) and its publish (EntryPublisher, the service
 * AuthorController::update delegates to), each resolved from the container. The installed
 * revision is the FormSchemaGate verdict, as `webnubs:install` learns it. A publish writes a
 * transient conformance row inside a rolled-back transaction, so nothing survives.
 */
class AuthoringAdapterTest extends TestCase
{
    use RefreshDatabase;

    private const WIDGET = 'grout-case-authoring-widget';

    private const RENAME_3_TO_5 = 'export const migrations = ['
        .'{version: 4, changelog: "Renamed heading to title.", lossy: false, migrate: ({heading, ...rest}) => ({...rest, title: heading})},'
        .'{version: 5, changelog: "Renamed blurb to summary.", lossy: true, migrate: ({blurb, ...rest}) => ({...rest, summary: blurb})}];';

    private string $base;

    protected function setUp(): void
    {
        parent::setUp();

        if ((new ExecutableFinder)->find('node') === null) {
            $this->markTestSkipped('node is not on PATH, so the authoring path cannot run here.');
        }
        if (! is_dir(config('grout.workspace').'/node_modules')) {
            $this->markTestSkipped('The WebNubs workspace has no node_modules; run pnpm install there.');
        }

        config(['grout.conformance.enabled' => true]);
        $this->base = sys_get_temp_dir().'/grout-authoring-'.bin2hex(random_bytes(4));
        File::ensureDirectoryExists($this->base);
    }

    protected function tearDown(): void
    {
        if (isset($this->base)) {
            File::deleteDirectory($this->base);
        }

        parent::tearDown();
    }

    #[Test]
    public function open_runs_the_author_pages_chain_from_the_entry_to_the_gates_revision(): void
    {
        [$status, $answer] = $this->adapter([
            'ask' => 'open',
            'widgetId' => self::WIDGET,
            'envelope' => self::envelope(3, ['heading' => 'Photosynthesis', 'blurb' => 'How leaves eat light.']),
            'formSchemas' => [self::WIDGET => self::schema(5, ['title', 'summary'], ['title', 'summary'])],
            'recordsModules' => [self::WIDGET => 'data:text/javascript;base64,'.base64_encode(self::RENAME_3_TO_5)],
        ]);

        $this->assertSame(0, $status);
        $this->assertSame('opened', $answer->outcome);
        $this->assertSame(3, $answer->declaredVersion);
        $this->assertSame(5, $answer->targetVersion);
        $this->assertEquals((object) ['title' => 'Photosynthesis', 'summary' => 'How leaves eat light.'], $answer->config);
        $this->assertSame([[3, 4, false], [4, 5, true]], array_map(fn (object $w) => [$w->fromVersion, $w->toVersion, $w->lossy], $answer->warnings));
        $this->assertSame([], $answer->needsAttention);
    }

    #[Test]
    public function open_opens_even_when_a_field_needs_attention(): void
    {
        [$status, $answer] = $this->adapter([
            'ask' => 'open',
            'widgetId' => self::WIDGET,
            'envelope' => self::envelope(2, ['title' => 'Photosynthesis']),
            'formSchemas' => [self::WIDGET => self::schema(2, ['title', 'audience'], ['title', 'audience'])],
            'recordsModules' => new \stdClass,
        ]);

        $this->assertSame(0, $status);
        $this->assertSame('opened', $answer->outcome);
        $this->assertSame([], $answer->warnings);
        $this->assertEquals([(object) ['pointer' => '/audience']], $answer->needsAttention);
    }

    #[Test]
    public function needs_attention_is_the_content_checks_derivation(): void
    {
        [$status, $answer] = $this->adapter([
            'ask' => 'needsAttention',
            'widgetId' => self::WIDGET,
            'envelope' => self::envelope(2, ['title' => 'Photosynthesis']),
            'formSchemas' => [self::WIDGET => self::schema(2, ['title', 'audience'], ['title', 'audience'])],
            'config' => ['title' => 'Photosynthesis'],
        ]);

        $this->assertSame(0, $status);
        $this->assertEquals((object) ['outcome' => 'needsAttention', 'fields' => [(object) ['pointer' => '/audience']]], $answer);
    }

    #[Test]
    public function the_adapter_asks_the_containers_content_check(): void
    {
        $this->app->bind(ContentCheck::class, fn () => new readonly class(new SettingsCheck, new NeedsAttention) extends ContentCheck
        {
            public function check(mixed $config, string $schemaText): array
            {
                return ['needsAttention' => [['pointer' => '/stand-in-sentinel']], 'valid' => true, 'errors' => []];
            }
        });

        [, $answer] = $this->adapter([
            'ask' => 'needsAttention',
            'widgetId' => self::WIDGET,
            'envelope' => self::envelope(2, ['title' => 'x']),
            'formSchemas' => [self::WIDGET => self::schema(2, ['title'], ['title'])],
            'config' => ['title' => 'x'],
        ]);

        $this->assertEquals([(object) ['pointer' => '/stand-in-sentinel']], $answer->fields);
    }

    #[Test]
    public function publish_refuses_a_config_that_needs_attention_and_writes_nothing(): void
    {
        [$status, $answer] = $this->adapter(self::publish(['title' => 'Photosynthesis and the leaf']));

        $this->assertSame(0, $status);
        $this->assertSame('refused', $answer->outcome);
        $this->assertNull($answer->envelope);
        $this->assertEquals([(object) ['pointer' => '/audience']], $answer->needsAttention);
        $this->assertSame(0, DB::table('content_instances')->count());
    }

    #[Test]
    public function publish_answers_the_envelope_read_back_from_the_row_the_write_produced(): void
    {
        [$status, $answer] = $this->adapter(self::publish(['title' => 'Photosynthesis and the leaf', 'audience' => 'learner']));

        $this->assertSame(0, $status);
        $this->assertSame('published', $answer->outcome);
        $this->assertSame('grout-case-authoring-instance', $answer->envelope->contentInstanceId);
        $entry = $answer->envelope->widgets[0];
        $this->assertSame(self::WIDGET, $entry->widgetId);
        $this->assertSame(2, $entry->configVersion);
        $this->assertEquals((object) ['title' => 'Photosynthesis and the leaf', 'audience' => 'learner'], $entry->config);
        $this->assertSame(0, DB::table('content_instances')->count(), 'the transient row survived');
    }

    #[Test]
    public function an_unknown_ask_or_non_json_input_exits_non_zero(): void
    {
        foreach (['{nope', '[]', '{"ask":"delete","widgetId":"w","envelope":{"widgets":[]},"formSchemas":{}}'] as $raw) {
            $this->app->instance('grout.conformance.stdin', fn () => $raw);
            $this->assertNotSame(0, Artisan::call('grout:conformance:authoring'), $raw);
        }
    }

    /** @return array{0: int, 1: object} */
    private function adapter(array $request): array
    {
        $json = json_encode($request, JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        $this->app->instance('grout.conformance.stdin', fn () => $json);
        $status = Artisan::call('grout:conformance:authoring');

        return [$status, json_decode(Artisan::output(), false, flags: JSON_THROW_ON_ERROR)];
    }

    private static function publish(array $config): array
    {
        return [
            'ask' => 'publish',
            'widgetId' => self::WIDGET,
            'envelope' => self::envelope(2, ['title' => 'Photosynthesis']),
            'formSchemas' => [self::WIDGET => self::schema(2, ['title', 'audience'], ['title', 'audience'])],
            'config' => $config,
        ];
    }

    /** cases.js authoringEnvelope(): one entry, no module. */
    private static function envelope(int $configVersion, array $config): array
    {
        return [
            'schemaVersion' => 1,
            'contentInstanceId' => 'grout-case-authoring-instance',
            'widgets' => [['widgetId' => self::WIDGET, 'config' => $config, 'configVersion' => $configVersion]],
        ];
    }

    /** cases.js formSchema(): `audience` is an enum, everything else a string field. */
    private static function schema(int $configVersion, array $required, array $fields): array
    {
        $properties = [];
        foreach ($fields as $i => $name) {
            $order = ($i + 1) * 10;
            $properties[$name] = $name === 'audience'
                ? ['x-grout' => ['label' => "grout.case.enum.{$order}.label", 'field' => 'enum', 'order' => $order], 'type' => 'string', 'enum' => ['learner', 'instructor']]
                : ['x-grout' => ['label' => "grout.case.string.{$order}.label", 'field' => 'string', 'order' => $order]];
        }

        return [
            '$schema' => 'https://json-schema.org/draft/2020-12/schema',
            'configVersion' => $configVersion,
            'type' => 'object',
            'required' => $required,
            'properties' => $properties,
        ];
    }
}
