<?php

namespace Tests\Feature\Grout;

use App\Grout\State\AttemptRecord;
use App\Models\ContentInstance;
use App\Models\LearnerState;
use App\Models\StateIncident;
use Database\Seeders\DemoContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\Test;
use RuntimeException;
use Tests\Feature\Grout\Concerns\SendsGroutBearer;
use Tests\TestCase;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * The HTTP contract around the whole-attempt store: GET and PUT /grout/state/{content}/{widget}.
 *
 * The budget arithmetic is StateStoreTest's; this file proves the wire. Bodies are sent raw,
 * because putJson re-encodes PHP arrays and cannot express `{}`, and responses are decoded in
 * object mode for the same reason.
 */
class StateApiTest extends TestCase
{
    use RefreshDatabase;
    use SendsGroutBearer;

    private const NUB = 'estimation-earth-circumference';

    private const MCQ = 'estimation-seconds-per-day';

    private const URL = '/grout/state/estimation-demo/'.self::NUB;

    private const MCQ_INTEGRITY = 'sha256-ebfec892542704dd1f8683d2334f518ff2d491dec7f5d614e2bc643e19b7d6b9';

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(DemoContentSeeder::class);
        $this->useGroutBearer('estimation-demo');
    }

    #[Test]
    public function a_write_is_read_back_and_an_empty_read_is_not_found(): void
    {
        $this->assertEquals((object) ['ok' => true, 'found' => false], $this->body($this->getJson(self::URL)->assertOk()));

        $value = '{"stateVersion":1,"payload":{"response":"40000","judgement":"correct"}}';
        $this->assertEquals((object) ['ok' => true], $this->body($this->putRaw(self::URL, '{"value":'.$value.'}')->assertOk()));

        $read = $this->body($this->getJson(self::URL)->assertOk());
        $this->assertTrue($read->ok);
        $this->assertTrue($read->found);
        $this->assertSame($value, AttemptRecord::encodeValue($read->value));
    }

    #[Test]
    public function values_keep_their_shape_over_the_wire(): void
    {
        foreach (['{}', '[]', '{"0":"z"}', 'null', '0.1', "\"é中😀 a/b \u{2028}\""] as $json) {
            $this->putRaw(self::URL, '{"value":'.$json.'}')->assertOk()->assertExactJson(['ok' => true]);

            $read = $this->body($this->getJson(self::URL));
            $this->assertTrue($read->found, $json);
            $this->assertTrue(property_exists($read, 'value'), $json);
            $this->assertSame($json, AttemptRecord::encodeValue($read->value), $json);
        }
    }

    #[Test]
    public function a_write_over_the_whole_attempt_capacity_is_refused_with_budget(): void
    {
        config(['grout.persistence.capacity_bytes' => 4096]);
        $a = json_encode(str_repeat('a', 3000));
        $this->putRaw('/grout/state/estimation-demo/'.self::MCQ, '{"value":'.$a.'}')->assertExactJson(['ok' => true]);
        $this->putRaw(self::URL, '{"value":"small"}')->assertExactJson(['ok' => true]);

        $this->putRaw(self::URL, '{"value":'.json_encode(str_repeat('b', 1500)).'}')
            ->assertOk()
            ->assertExactJson(['ok' => false, 'code' => 'budget']);

        $this->assertSame('small', $this->body($this->getJson(self::URL))->value);
        $this->assertSame(1, StateIncident::where('code', 'budget')->count());
    }

    #[Test]
    public function an_unknown_content_or_widget_is_not_found_and_writes_nothing(): void
    {
        // A token names one content instance, and its scope is checked before the content is
        // looked up: another content, real or not, is forbidden rather than found or not found.
        foreach ([
            '/grout/state/no-such-content/'.self::NUB,
            '/grout/state/photosynthesis-demo/'.self::NUB,
        ] as $url) {
            $this->getJson($url)->assertForbidden();
            $this->putRaw($url, '{"value":1}')->assertForbidden();
        }
        $this->getJson('/grout/state/estimation-demo/no-such-widget')->assertNotFound();
        $this->putRaw('/grout/state/estimation-demo/no-such-widget', '{"value":1}')->assertNotFound();

        $this->assertSame(0, LearnerState::count());
        $this->assertSame(0, StateIncident::count());
    }

    #[Test]
    public function two_learners_never_see_each_others_rows(): void
    {
        $a = str_repeat('a', 32);
        $b = str_repeat('b', 32);
        $asA = $this->groutBearerHeader('estimation-demo', $a);
        $asB = $this->groutBearerHeader('estimation-demo', $b);

        $this->putRaw(self::URL, '{"value":"a-answer"}', $asA)->assertExactJson(['ok' => true]);
        $this->assertFalse($this->body($this->call('GET', self::URL, [], [], [], $asB + ['HTTP_ACCEPT' => 'application/json']))->found);
        $this->putRaw(self::URL, '{"value":"b-answer"}', $asB)->assertExactJson(['ok' => true]);

        $this->assertSame('a-answer', $this->body($this->call('GET', self::URL, [], [], [], $asA + ['HTTP_ACCEPT' => 'application/json']))->value);
        $this->assertSame('b-answer', $this->body($this->call('GET', self::URL, [], [], [], $asB + ['HTTP_ACCEPT' => 'application/json']))->value);

        $this->assertSame(2, LearnerState::count());
        $this->assertEqualsCanonicalizing([$a, $b], LearnerState::pluck('learner_key')->all());
    }

    #[Test]
    public function learner_and_scope_fields_in_the_request_are_ignored(): void
    {
        $this->putRaw(self::URL, '{"value":"victim-answer"}', $this->groutBearerHeader('estimation-demo', str_repeat('b', 32)))->assertExactJson(['ok' => true]);

        $this->useGroutBearer('estimation-demo', str_repeat('a', 32));

        $this->putRaw(self::URL.'?learner_key='.str_repeat('b', 32), json_encode([
            'value' => 'attacker',
            'learner_key' => str_repeat('b', 32),
            'learnerKey' => str_repeat('b', 32),
            'contentInstanceId' => 'photosynthesis-demo',
            'widgetId' => self::MCQ,
        ]))->assertExactJson(['ok' => true]);
        $this->assertSame('attacker', $this->body($this->getJson(self::URL.'?learner_key='.str_repeat('b', 32)))->value);
        $this->assertSame('"victim-answer"', LearnerState::where('learner_key', str_repeat('b', 32))->sole()->value);
        $this->assertSame('"attacker"', LearnerState::where('learner_key', str_repeat('a', 32))->sole()->value);
        $this->assertSame(self::NUB, LearnerState::where('learner_key', str_repeat('a', 32))->sole()->widget_id);
        $this->assertSame(2, LearnerState::count());
    }

    #[Test]
    public function the_learner_key_is_random_stable_and_not_the_session_id(): void
    {
        // The page mints the session learner and a token bound to it; the endpoints see only
        // the token.
        $this->withServerVariables(['HTTP_AUTHORIZATION' => '']);
        $this->flushSession();
        $this->installModules();
        $page = $this->get('/content/estimation-demo')->assertOk();
        $key = session('grout.learner_key');

        $this->assertMatchesRegularExpression('/^[0-9a-f]{32}$/', $key);
        $this->assertNotSame(session()->getId(), $key);
        $page->assertDontSee($key, escape: false);

        preg_match('/<script type="application\/json" id="grout-data">(.*?)<\/script>/s', $page->getContent(), $m);
        $asPage = ['HTTP_AUTHORIZATION' => 'Bearer '.json_decode($m[1], true, flags: JSON_THROW_ON_ERROR)['persistence']['token']];

        $put = $this->putRaw(self::URL, '{"value":1}', $asPage)->assertOk();
        $this->assertStringNotContainsString($key, $put->getContent());

        $before = session()->getId();
        session()->regenerate();
        $this->assertNotSame($before, session()->getId());
        $this->assertSame($key, session('grout.learner_key'));

        $get = $this->call('GET', self::URL, [], [], [], $asPage + ['HTTP_ACCEPT' => 'application/json'])->assertOk();
        $this->assertSame(1, $this->body($get)->value);
        $this->assertStringNotContainsString($key, $get->getContent());
        $this->assertSame($key, LearnerState::sole()->learner_key);
    }

    #[Test]
    public function a_write_without_a_bearer_token_is_refused(): void
    {
        $this->withServerVariables(['HTTP_AUTHORIZATION' => '']);
        $this->withSession(['grout.learner_key' => str_repeat('a', 32)]);

        $this->putRaw(self::URL, '{"value":1}')->assertUnauthorized();
        $this->putRaw(self::URL, '{"value":1}', ['HTTP_SEC_FETCH_SITE' => 'cross-site'])->assertUnauthorized();
        $this->assertSame(0, LearnerState::count());
    }

    #[Test]
    public function a_body_that_is_not_a_value_envelope_is_refused_with_payload(): void
    {
        $deep = str_repeat('[', AttemptRecord::MAX_DEPTH + 1).str_repeat(']', AttemptRecord::MAX_DEPTH + 1);

        foreach (['{nope', '[1]', '"x"', '{}', '{"other":1}', '{"value":'.$deep.'}'] as $raw) {
            $this->putRaw(self::URL, $raw)->assertOk()->assertExactJson(['ok' => false, 'code' => 'payload']);
        }

        $this->assertSame(0, LearnerState::count());
        $this->assertSame(6, StateIncident::where('kind', 'write_refused')->where('code', 'payload')->count());

        $fits = str_repeat('[', AttemptRecord::MAX_DEPTH).str_repeat(']', AttemptRecord::MAX_DEPTH);
        $this->putRaw(self::URL, '{"value":'.$fits.'}')->assertExactJson(['ok' => true]);
    }

    #[Test]
    public function a_body_over_the_ceiling_is_refused_before_it_is_decoded(): void
    {
        config(['grout.persistence.capacity_bytes' => 4096]);
        $raw = '{"value":"'.str_repeat('x', 4 * 4096).'"}';

        $this->putRaw(self::URL, $raw)->assertOk()->assertExactJson(['ok' => false, 'code' => 'budget']);

        $this->assertSame(0, LearnerState::count());
        $incident = StateIncident::sole();
        $this->assertSame('budget', $incident->code);
        $this->assertSame(['requestBytes' => strlen($raw), 'ceilingBytes' => 4 * 4096, 'decoded' => false], $incident->detail);
    }

    #[Test]
    public function a_store_failure_is_never_reported_as_saved(): void
    {
        $this->putRaw(self::URL, '{"value":"before"}')->assertExactJson(['ok' => true]);
        LearnerState::saving(fn () => throw new RuntimeException('disk full'));

        try {
            $response = $this->putRaw(self::URL, '{"value":"after"}');
        } finally {
            LearnerState::flushEventListeners();
        }

        $this->assertGreaterThanOrEqual(500, $response->getStatusCode());
        $this->assertSame('"before"', LearnerState::sole()->value);
        $incident = StateIncident::sole();
        $this->assertSame('write_refused', $incident->kind);
        $this->assertSame('transport', $incident->code);
        $this->assertSame(['error' => 'RuntimeException'], $incident->detail);
    }

    #[Test]
    public function a_widget_id_with_a_slash_is_addressable(): void
    {
        ContentInstance::create([
            'public_id' => 'slash-demo',
            'title' => 'Slash',
            'schema_version' => 1,
            'widgets' => [['widgetId' => 'unit/é', 'module' => 'widgets/webnubs-widget-mcq.js', 'configVersion' => 1, 'config' => []]],
        ]);
        $this->useGroutBearer('slash-demo');

        $this->putRaw('/grout/state/slash-demo/unit%2F%C3%A9', '{"value":"ok"}')->assertExactJson(['ok' => true]);

        $this->assertSame('ok', $this->body($this->getJson('/grout/state/slash-demo/unit%2F%C3%A9'))->value);
        $this->assertSame('unit/é', LearnerState::sole()->widget_id);
    }

    #[Test]
    public function the_page_hands_boot_the_persistence_block(): void
    {
        $this->installModules();

        $html = $this->get('/content/estimation-demo')->assertOk()->getContent();
        preg_match('/<script type="application\/json" id="grout-data">(.*?)<\/script>/s', $html, $m);
        $boot = json_decode($m[1], true, flags: JSON_THROW_ON_ERROR);

        $persistence = $boot['persistence'];
        $this->assertMatchesRegularExpression('/\Agrt_[A-Za-z0-9_-]{43}\z/', $persistence['token']);
        unset($persistence['token']);
        $this->assertSame([
            'stateUrl' => url('/grout/state'),
            'eventsUrl' => url('/grout/events'),
            'incidentsUrl' => url('/grout/incidents'),
            'csrfToken' => session()->token(),
            'tokenRefreshUrl' => url('/grout/tokens'),
            'capacityBytes' => 65536,
            'capacityProvenance' => 'grout-host-database',
        ], $persistence);
    }

    private function putRaw(string $uri, string $raw, array $server = []): TestResponse
    {
        return $this->call('PUT', $uri, [], [], [], array_merge([
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
        ], $server), $raw);
    }

    private function body(TestResponse $response): object
    {
        return json_decode($response->getContent(), false, flags: JSON_THROW_ON_ERROR);
    }

    private function installModules(): void
    {
        InstalledModule::create([
            'path' => 'widgets/webnubs-widget-mcq.js',
            'name' => 'test-'.basename('widgets/webnubs-widget-mcq.js', '.js'),
            'disk' => 'public',
            'externals' => [],
            'served_path' => Installer::servedPath('widgets/webnubs-widget-mcq.js', Integrity::parse(self::MCQ_INTEGRITY)->digest),
            'integrity' => self::MCQ_INTEGRITY,
            'title' => 'Multiple choice question',
        ]);
        InstalledModule::create([
            'path' => 'widgets/webnubs-estimate.js',
            'name' => 'test-'.basename('widgets/webnubs-estimate.js', '.js'),
            'disk' => 'public',
            'externals' => [],
            'served_path' => Installer::servedPath('widgets/webnubs-estimate.js', hash_file('sha256', base_path('nubs/webnubs-estimate/webnubs-estimate.js'))),
            'integrity' => (string) Integrity::ofFile(base_path('nubs/webnubs-estimate/webnubs-estimate.js')),
            'title' => 'webnubs-estimate.js',
        ]);
    }
}
