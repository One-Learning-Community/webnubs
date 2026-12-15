<?php

namespace Tests\Feature\Grout;

use App\Grout\Authoring\ContentCheck;
use App\Grout\Authoring\EntryPublisher;
use App\Models\ContentInstance;
use ArrayObject;
use Closure;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use RuntimeException;
use Tests\Feature\Grout\Concerns\AuthorsContent;
use Tests\TestCase;
use WebNubs\Laravel\Registry\Models\InstalledModuleFile;

/**
 * The save (D-08): CSRF, the body's shape and size, then the order the server decides in —
 * configVersion (MIGRATE-037), needs-attention (MIGRATE-044), validation with the browser's own
 * validator (FORM-026) — and one transaction. Every refusal writes nothing at all.
 *
 * The needs-attention and validation cases run the REAL node check against the workspace.
 */
class AuthorSaveTest extends TestCase
{
    use AuthorsContent;
    use RefreshDatabase;

    private const MCQ = '/author/content/photosynthesis-demo/widgets/photosynthesis-inputs';

    private const STEPS = '/author/content/unit-review/widgets/unit-review-steps';

    private const FLAGS = JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE;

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

    #[Test]
    public function a_save_without_a_csrf_token_or_from_another_site_is_refused(): void
    {
        $this->enforceCsrf();
        $this->get(self::MCQ)->assertOk();
        $before = self::rawWidgets('photosynthesis-demo');
        $body = $this->body(self::mcqConfig());

        $this->putRaw(self::MCQ, $body)->assertStatus(419);
        $this->putRaw(self::MCQ, $body, ['HTTP_SEC_FETCH_SITE' => 'cross-site'])->assertStatus(419);
        $this->assertSame($before, self::rawWidgets('photosynthesis-demo'));

        $this->putRaw(self::MCQ, $body, ['HTTP_X_CSRF_TOKEN' => session()->token()])
            ->assertOk()
            ->assertExactJson(['ok' => true]);
    }

    /** The SRI of the current installed module a stored path names. */
    private function pinFor(string $path): string
    {
        return \WebNubs\Laravel\Registry\Models\InstalledModule::current()->where('path', $path)->sole()->integrity->toSri();
    }

    #[Test]
    public function saving_pins_an_entry_still_stored_as_a_path_to_the_module_it_was_edited_against(): void
    {
        $mcq = $this->modules['widgets/webnubs-widget-mcq.js'];
        $this->assertSame('widgets/webnubs-widget-mcq.js', json_decode(self::rawWidgets('photosynthesis-demo'))[0]->module);

        $this->putRaw(self::MCQ, $this->body(self::mcqConfig()))->assertOk();

        $module = json_decode(self::rawWidgets('photosynthesis-demo'))[0]->module;
        $this->assertSame(['url', 'integrity'], array_keys(get_object_vars($module)));
        $this->assertSame($mcq->integrity->toSri(), $module->integrity);
    }

    #[Test]
    public function saving_an_entry_pinned_to_an_older_version_keeps_that_pin(): void
    {
        $mcq = $this->modules['widgets/webnubs-widget-mcq.js'];
        $reference = app(\WebNubs\Laravel\Delivery\Content\ModuleReferences::class)->for($mcq);
        $content = ContentInstance::where('public_id', 'photosynthesis-demo')->firstOrFail();
        $widgets = $content->widgets;
        $widgets[0]['module'] = $reference;
        $content->update(['widgets' => $widgets]);
        $mcq->update(['is_current' => false]);
        $hex = hash('sha256', 'updated bytes');
        \WebNubs\Laravel\Registry\Models\InstalledModule::create([
            'path' => $mcq->path, 'name' => $mcq->name, 'disk' => $mcq->disk, 'externals' => [],
            'served_path' => \WebNubs\Laravel\Registry\Installer::servedPath($mcq->path, $hex), 'integrity' => 'sha256-'.$hex,
            'title' => $mcq->title, 'config_version' => 1,
        ]);

        $this->putRaw(self::MCQ, $this->body(self::mcqConfig()))->assertOk();

        $this->assertSame($reference['integrity'], json_decode(self::rawWidgets('photosynthesis-demo'))[0]->module->integrity);
    }

    #[Test]
    public function a_body_that_is_not_a_save_is_malformed_and_writes_nothing(): void
    {
        $before = self::rawWidgets('photosynthesis-demo');
        $config = json_encode(self::mcqConfig(), self::FLAGS);
        $deep = str_repeat('[', 64).str_repeat(']', 64);

        foreach ([
            '{nope',
            '[]',
            '"x"',
            '{"config":'.$config.',"configVersion":"1"}',
            '{"config":'.$config.',"configVersion":1.0}',
            '{"configVersion":1}',
            '{"config":'.$config.'}',
            '{"config":'.$config.',"configVersion":1,"widgetId":"other"}',
            '{"config":'.$deep.',"configVersion":1}',
        ] as $raw) {
            $this->putRaw(self::MCQ, $raw)->assertStatus(422)->assertExactJson(['ok' => false, 'reason' => 'malformed']);
        }

        $this->assertSame($before, self::rawWidgets('photosynthesis-demo'));
    }

    #[Test]
    public function a_body_over_one_mebibyte_is_refused_before_it_is_decoded(): void
    {
        $before = self::rawWidgets('photosynthesis-demo');

        $this->putRaw(self::MCQ, '{"config":"'.str_repeat('x', 1048576).'","configVersion":1}')->assertStatus(413);

        $this->assertSame($before, self::rawWidgets('photosynthesis-demo'));
    }

    #[Test]
    public function a_required_field_with_no_value_needs_attention_and_writes_nothing(): void
    {
        $before = self::rawWidgets('photosynthesis-demo');
        $config = self::mcqConfig();
        unset($config->stem);

        $response = $this->putRaw(self::MCQ, $this->body($config))->assertOk();
        $body = json_decode($response->getContent(), false, 512, JSON_THROW_ON_ERROR);

        $this->assertFalse($body->ok);
        $this->assertSame('needs-attention', $body->reason);
        $this->assertSame(['/stem'], array_column($body->problems, 'pointer'));
        $this->assertStringContainsString('required', $body->problems[0]->message);
        $this->assertStringContainsString('MIGRATE-044', $body->problems[0]->message);
        $this->assertSame($before, self::rawWidgets('photosynthesis-demo'));
    }

    #[Test]
    public function needs_attention_is_decided_before_validation(): void
    {
        $config = self::mcqConfig();
        unset($config->stem);
        $config->options = [];

        $body = json_decode($this->putRaw(self::MCQ, $this->body($config))->assertOk()->getContent());

        $this->assertSame('needs-attention', $body->reason);
    }

    #[Test]
    public function a_config_the_validator_refuses_is_invalid_and_writes_nothing(): void
    {
        $before = self::rawWidgets('photosynthesis-demo');
        $config = self::mcqConfig();
        $config->options = [];

        $body = json_decode($this->putRaw(self::MCQ, $this->body($config))->assertOk()->getContent(), false, 512, JSON_THROW_ON_ERROR);

        $this->assertSame(['ok', 'reason', 'problems'], array_keys(get_object_vars($body)));
        $this->assertFalse($body->ok);
        $this->assertSame('invalid', $body->reason);
        $this->assertContains('/options', array_column($body->problems, 'pointer'));
        foreach ($body->problems as $problem) {
            $this->assertSame(['pointer', 'message'], array_keys(get_object_vars($problem)));
            $this->assertIsString($problem->message);
            $this->assertNotSame('', $problem->message);
        }
        $this->assertSame($before, self::rawWidgets('photosynthesis-demo'));
    }

    #[Test]
    public function an_empty_object_config_stays_an_object_and_nothing_else_moves(): void
    {
        $before = self::entries('unit-review');

        $this->putRaw(self::STEPS, '{"config":{},"configVersion":1}')->assertOk()->assertExactJson(['ok' => true]);

        $after = self::entries('unit-review');
        $this->assertStringContainsString('"config":{}', $after[0]);
        // The one thing a first save adds is the pin: the entry's path string becomes {url, integrity}.
        $old = json_decode($before[0]);
        $new = json_decode($after[0]);
        $this->assertSame($this->pinFor($old->module), $new->module->integrity);
        $this->assertSame(array_keys(get_object_vars($old)), array_keys(get_object_vars($new)));
        unset($old->module, $new->module);
        $this->assertEquals($old, $new, 'the entry already held {} at 1, so nothing else moved');
        $this->assertSame(array_slice($before, 1), array_slice($after, 1));
        $this->assertStringContainsString('"config":{}', self::rawWidgets('unit-review'));
    }

    #[Test]
    public function a_save_replaces_only_its_entrys_config_and_config_version(): void
    {
        $before = self::entries('estimation-demo');
        $config = ContentInstance::where('public_id', 'estimation-demo')->sole()->widgets[0]['config'];
        $config->stem = 'Roughly how many *seconds* are in a day?';

        $this->putRaw('/author/content/estimation-demo/widgets/estimation-seconds-per-day', $this->body($config))
            ->assertOk()->assertExactJson(['ok' => true]);

        $after = self::entries('estimation-demo');
        $this->assertSame($before[1], $after[1], 'the other entry is byte-identical');
        $old = json_decode($before[0]);
        $new = json_decode($after[0]);
        $this->assertSame(array_keys(get_object_vars($old)), array_keys(get_object_vars($new)), 'same keys, same order');
        $this->assertSame($old->widgetId, $new->widgetId);
        $this->assertSame($this->pinFor($old->module), $new->module->integrity, 'the first save pins the path to the module edited');
        $this->assertSame('Roughly how many *seconds* are in a day?', $new->config->stem);
    }

    #[Test]
    public function a_containers_own_keys_are_untouched_by_a_save(): void
    {
        $before = json_decode(self::entries('unit-review')[0]);

        $this->putRaw(self::STEPS, '{"config":{},"configVersion":1}')->assertOk();

        $after = json_decode(self::entries('unit-review')[0]);
        foreach (['widgetId', 'slots', 'aggregationPolicy', 'unattemptedChildPolicy', 'gates'] as $key) {
            $this->assertEquals($before->{$key}, $after->{$key}, $key);
        }
        $this->assertSame($this->pinFor($before->module), $after->module->integrity);
        $this->assertSame(array_keys(get_object_vars($before)), array_keys(get_object_vars($after)));
    }

    #[Test]
    public function a_save_goes_through_the_containers_entry_publisher(): void
    {
        $calls = new ArrayObject;
        $this->app->bind(EntryPublisher::class, fn ($app) => new class($app->make(ContentCheck::class), $calls) extends EntryPublisher
        {
            public function __construct(ContentCheck $check, private ArrayObject $calls)
            {
                parent::__construct($check);
            }

            public function publish(ContentInstance $content, string $widgetId, mixed $config, int $configVersion, ?int $installedConfigVersion, string $modulePath, string|Closure $schemaText, ?object $tokens = null, ?array $moduleReference = null): array
            {
                $this->calls[] = [$content->public_id, $widgetId, $configVersion, $installedConfigVersion, $modulePath];

                return parent::publish($content, $widgetId, $config, $configVersion, $installedConfigVersion, $modulePath, $schemaText, $tokens, $moduleReference);
            }
        });

        $config = self::mcqConfig();
        $config->stem = 'through the publisher';

        $this->putRaw(self::MCQ, $this->body($config))->assertOk()->assertExactJson(['ok' => true]);

        $this->assertSame([['photosynthesis-demo', 'photosynthesis-inputs', 1, 1, 'widgets/webnubs-widget-mcq.js']], $calls->getArrayCopy());
        $this->assertStringContainsString('through the publisher', self::rawWidgets('photosynthesis-demo'));
    }

    #[Test]
    public function a_fault_after_the_update_and_before_commit_leaves_both_members_old(): void
    {
        $before = self::rawWidgets('photosynthesis-demo');
        $config = self::mcqConfig();
        $config->stem = 'never committed';
        ContentInstance::saved(fn () => throw new RuntimeException('fault after the UPDATE'));

        $response = $this->putRaw(self::MCQ, $this->body($config));

        $this->assertGreaterThanOrEqual(500, $response->getStatusCode());
        $this->assertStringNotContainsString('"ok":true', $response->getContent());
        $this->assertSame($before, self::rawWidgets('photosynthesis-demo'));
    }

    #[Test]
    public function a_save_is_exactly_one_update_of_content_instances(): void
    {
        $config = self::mcqConfig();
        $config->stem = 'one update';
        $updates = [];
        DB::listen(function ($query) use (&$updates) {
            if (preg_match('/^\s*update\s+"?content_instances"?/i', $query->sql) === 1) {
                $updates[] = $query->sql;
            }
        });

        $this->putRaw(self::MCQ, $this->body($config))->assertOk()->assertExactJson(['ok' => true]);

        $this->assertCount(1, $updates);
    }

    #[Test]
    public function tampered_form_schema_bytes_stop_the_save_and_write_nothing(): void
    {
        $before = self::rawWidgets('photosynthesis-demo');
        $row = InstalledModuleFile::where('installed_module_id', $this->modules['widgets/webnubs-widget-mcq.js']->id)
            ->where('role', 'form-schema')->sole();
        file_put_contents(config('filesystems.disks.grout_authoring.root').'/'.$row->stored_path, '{"configVersion":1,"type":"object"}');

        $this->putRaw(self::MCQ, $this->body(self::mcqConfig()))
            ->assertStatus(503)
            ->assertExactJson(['ok' => false, 'reason' => 'unavailable']);

        $this->assertSame($before, self::rawWidgets('photosynthesis-demo'));
    }

    #[Test]
    public function saved_markdown_reaches_the_content_page_verbatim(): void
    {
        $config = self::mcqConfig();
        $config->stem = "Which **gas**?\n\n- a `list` item <b>not html</b>";

        $this->putRaw(self::MCQ, $this->body($config))->assertOk()->assertExactJson(['ok' => true]);

        $html = $this->get('/content/photosynthesis-demo')->assertOk()->getContent();
        preg_match('/<script type="application\/json" data-grout-data>(.*?)<\/script>/s', $html, $m);
        $this->assertSame($config->stem, json_decode($m[1])->content->widgets[0]->config->stem);
        $this->assertStringNotContainsString('<b>not html</b>', $html);
    }

    private function body(object $config, int $configVersion = 1): string
    {
        return json_encode(['config' => $config, 'configVersion' => $configVersion], self::FLAGS);
    }

    /** @return list<string> each stored entry, re-encoded exactly as the cast writes it */
    private static function entries(string $publicId): array
    {
        return array_map(
            fn ($entry) => json_encode($entry, self::FLAGS | JSON_THROW_ON_ERROR),
            json_decode(self::rawWidgets($publicId), false, 512, JSON_THROW_ON_ERROR),
        );
    }

    private function enforceCsrf(): void
    {
        $this->app->bind(PreventRequestForgery::class, fn ($app) => new class($app, $app['encrypter']) extends PreventRequestForgery
        {
            protected function runningUnitTests()
            {
                return false;
            }
        });
    }

    /** The stored MCQ entry, decoded in object mode. */
    private static function storedMcq(): object
    {
        return json_decode(self::rawWidgets('photosynthesis-demo'), false, 512, JSON_THROW_ON_ERROR)[0];
    }

    private function bodyWithTokens(mixed $tokens): string
    {
        return json_encode(['config' => self::mcqConfig(), 'configVersion' => 1, 'tokens' => $tokens], self::FLAGS);
    }

    #[Test]
    public function a_save_with_tokens_stores_them_on_the_entry_and_an_empty_set_removes_them(): void
    {
        $this->putRaw(self::MCQ, $this->bodyWithTokens(['--wn-accent' => '#123456']))->assertOk()->assertExactJson(['ok' => true]);
        $this->assertEquals((object) ['--wn-accent' => '#123456'], self::storedMcq()->tokens);

        $this->putRaw(self::MCQ, $this->bodyWithTokens(new \stdClass))->assertOk()->assertExactJson(['ok' => true]);
        $this->assertObjectNotHasProperty('tokens', self::storedMcq());
    }

    #[Test]
    public function a_save_without_tokens_keeps_the_stored_ones(): void
    {
        $this->putRaw(self::MCQ, $this->bodyWithTokens(['--wn-accent' => '#123456']))->assertOk();

        $this->putRaw(self::MCQ, $this->body(self::mcqConfig()))->assertOk()->assertExactJson(['ok' => true]);

        $this->assertEquals((object) ['--wn-accent' => '#123456'], self::storedMcq()->tokens);
    }

    #[Test]
    public function tokens_of_the_wrong_shape_are_malformed_and_write_nothing(): void
    {
        $before = self::rawWidgets('photosynthesis-demo');

        foreach ([['#123456'], ['accent' => '#123456'], ['--wn-accent' => 1], ['--wn-accent' => str_repeat('a', 129)], 'red', null] as $tokens) {
            $this->putRaw(self::MCQ, $this->bodyWithTokens($tokens))->assertStatus(422)->assertExactJson(['ok' => false, 'reason' => 'malformed']);
        }

        $this->assertSame($before, self::rawWidgets('photosynthesis-demo'));
    }
}
