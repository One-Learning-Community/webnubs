<?php

namespace Tests\Delivery\Page;

use Illuminate\Http\Request;
use InvalidArgumentException;
use PHPUnit\Framework\Attributes\Test;
use Tests\Delivery\Fixtures\FixedLearnerResolver;
use Tests\Delivery\Http\DeliveryTestCase;
use WebNubs\Laravel\Delivery\Access\AccessTokens;
use WebNubs\Laravel\Delivery\Learner\LearnerResolver;
use WebNubs\Laravel\Delivery\Page\ModuleNotInstalled;
use WebNubs\Laravel\Delivery\Page\PlayerEndpoints;
use WebNubs\Laravel\Delivery\Page\PlayerNotInstalled;
use WebNubs\Laravel\Delivery\Page\PlayerPage;
use WebNubs\Laravel\Delivery\Page\Placement;
use WebNubs\Laravel\Delivery\Page\RuntimeNotInstalled;
use WebNubs\Laravel\Delivery\Prebuilt\Models\PrebuiltSetRecord;

final class PlayerPageTest extends DeliveryTestCase
{
    use PreparesPages;

    private const LEARNER = 'learner-key-7c1f9a';

    protected function setUp(): void
    {
        parent::setUp();
        $this->preparePages();
        $this->installModule('widgets/mcq.js');
        $this->app->instance(LearnerResolver::class, new FixedLearnerResolver(self::LEARNER));
        $this->resolveEnvelopes([
            'a' => self::envelope('['.self::entry('one').']'),
            'b' => self::envelope('['.self::entry('one').','.self::entry('two', config: '{"q":"?"}').']'),
            'stale' => self::envelope('['.self::entry('one', configVersion: 9).']'),
            'orphan' => self::envelope('['.self::entry('one', 'widgets/gone.js').']'),
        ]);
    }

    protected function tearDown(): void
    {
        $this->tearDownDistributionRoots();
        parent::tearDown();
    }

    private function page(): PlayerPage
    {
        return $this->app->make(PlayerPage::class);
    }

    private function request(bool $session = false): Request
    {
        $request = Request::create('/page');
        if ($session) {
            $store = $this->app->make('session.store');
            $store->start();
            $request->setLaravelSession($store);
        }

        return $request;
    }

    private function build(string $kind): string
    {
        return PrebuiltSetRecord::where('kind', $kind)->where('active', true)->firstOrFail()->build;
    }

    #[Test]
    public function two_placements_share_one_map_and_get_their_own_tokens(): void
    {
        $data = $this->page()->render(['a', 'b'], $this->request());

        $this->assertCount(2, $data->placements());
        $tokens = [];
        foreach ($data->placements() as $i => $placement) {
            $block = $placement->block;
            $this->assertSame(1, $block['dataFormat']);
            $this->assertSame('inline', $block['mode']);
            $this->assertSame(['primary' => self::ASSETS.'/'], $block['origins']);
            $this->assertSame(['a', 'b'][$i], $block['content']['contentInstanceId']);
            $this->assertArrayNotHasKey('importMap', $block);
            $token = app(AccessTokens::class)->find($block['persistence']['token']);
            $this->assertSame(['a', 'b'][$i], $token->contentId);
            $this->assertSame(self::LEARNER, $token->learnerKey);
            $tokens[] = $block['persistence']['token'];
        }
        $this->assertCount(2, array_unique($tokens));
        $this->assertSame($this->app->make(\WebNubs\Laravel\Delivery\Page\RuntimeImportMap::class)->forPage(), $data->importMap());
    }

    #[Test]
    public function the_persistence_block_names_the_endpoints_and_the_capacity(): void
    {
        $persistence = $this->page()->render(['a'], $this->request(session: true))->placements()[0]->block['persistence'];

        $this->assertSame(
            ['stateUrl', 'eventsUrl', 'incidentsUrl', 'hostRecordUrl', 'resultUrl', 'token', 'tokenRefreshUrl', 'csrfToken', 'capacityBytes', 'capacityProvenance'],
            array_keys($persistence),
        );
        $this->assertSame(url('/webnubs/state'), $persistence['stateUrl']);
        $this->assertSame(url('/webnubs/host-record'), $persistence['hostRecordUrl']);
        $this->assertSame(url('/webnubs/result'), $persistence['resultUrl']);
        $this->assertSame(url('/webnubs/events'), $persistence['eventsUrl']);
        $this->assertSame(url('/webnubs/incidents'), $persistence['incidentsUrl']);
        $this->assertSame(url('/webnubs/tokens'), $persistence['tokenRefreshUrl']);
        $this->assertSame(65536, $persistence['capacityBytes']);
        $this->assertSame('webnubs-laravel-database', $persistence['capacityProvenance']);
        $this->assertNotSame('', $persistence['csrfToken']);
    }

    #[Test]
    public function with_no_session_there_is_no_csrf_token(): void
    {
        $persistence = $this->page()->render(['a'], $this->request())->placements()[0]->block['persistence'];

        $this->assertArrayNotHasKey('csrfToken', $persistence);
    }

    #[Test]
    public function the_endpoints_are_a_contract_a_host_can_bind(): void
    {
        $this->app->instance(PlayerEndpoints::class, new class implements PlayerEndpoints
        {
            public function state(): string { return 'https://h.test/api/state'; }

            public function events(): string { return 'https://h.test/api/events'; }

            public function incidents(): string { return 'https://h.test/api/incidents'; }

            public function tokenRefresh(): string { return 'https://h.test/api/token'; }

            public function frame(string $contentId): string { return "https://h.test/f/{$contentId}"; }

            public function hostRecord(): string { return 'https://h.test/api/host-record'; }

            public function result(): string { return 'https://h.test/api/result'; }
        });

        $persistence = $this->page()->render(['a'], $this->request())->placements()[0]->block['persistence'];

        $this->assertSame('https://h.test/api/state', $persistence['stateUrl']);
        $this->assertSame('https://h.test/api/token', $persistence['tokenRefreshUrl']);
        $this->assertSame('https://h.test/api/host-record', $persistence['hostRecordUrl']);
        $this->assertSame('https://h.test/api/result', $persistence['resultUrl']);
    }

    #[Test]
    public function the_learner_key_is_in_no_block(): void
    {
        $data = $this->page()->render(['a', 'b'], $this->request(session: true));

        $everything = json_encode([
            array_map(fn (Placement $p) => $p->block, $data->placements()),
            $data->importMap(), $data->policy(), $data->bootUrl(), $data->bootIntegrity(), $data->nonce(),
        ]);
        $this->assertStringNotContainsString(self::LEARNER, $everything);

        config(['webnubs.delivery.isolation' => 'frame']);
        $this->bindFrameEndpoint();
        $framed = $this->page()->render(['a'], $this->request());
        $this->assertStringNotContainsString(self::LEARNER, json_encode(array_map(fn (Placement $p) => $p->block, $framed->placements())));
        $this->assertStringNotContainsString(self::LEARNER, json_encode($this->page()->frame('a')));
    }

    #[Test]
    public function duplicate_content_is_refused(): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('"a"');

        $this->page()->render(['a', 'b', 'a'], $this->request());
    }

    #[Test]
    public function content_the_resolver_does_not_know_is_refused(): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('"nope"');

        $this->page()->render(['a', 'nope'], $this->request());
    }

    #[Test]
    public function one_bad_placement_does_not_refuse_the_page(): void
    {
        $data = $this->page()->render(['orphan', 'a', 'stale'], $this->request());

        [$orphan, $good, $stale] = $data->placements();
        $this->assertNull($orphan->block);
        $this->assertStringContainsString('"widgets/gone.js", which is not installed', (string) $orphan->message);
        $this->assertSame('orphan', $orphan->contentId);
        $this->assertNotNull($good->block);
        $this->assertNull($good->message);
        $this->assertNull($stale->block);
        $this->assertStringContainsString('MIGRATE-035', (string) $stale->message);
    }

    #[Test]
    public function a_content_id_with_a_slash_is_refused(): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('"a/b"');

        $this->page()->render(['a/b'], $this->request());
    }

    #[Test]
    public function an_empty_or_overlong_learner_key_is_refused_naming_the_resolver(): void
    {
        foreach (['', str_repeat('k', 65)] as $key) {
            $resolver = new class($key) implements LearnerResolver
            {
                public function __construct(private readonly string $key) {}

                public function current(Request $request): string { return $this->key; }

                public function known(Request $request): ?string { return $this->key; }
            };
            $this->app->instance(LearnerResolver::class, $resolver);
            $this->app->forgetScopedInstances();

            try {
                $this->page()->render(['a'], $this->request());
                $this->fail('expected UnexpectedValueException');
            } catch (\UnexpectedValueException $e) {
                $this->assertStringContainsString($resolver::class, $e->getMessage());
                $this->assertStringContainsString('1 to 64', $e->getMessage());
            }
        }

        $this->app->instance(LearnerResolver::class, new FixedLearnerResolver(str_repeat('k', 64)));
        $this->app->forgetScopedInstances();
        $this->assertNotNull($this->page()->render(['a'], $this->request())->placements()[0]->block);
    }

    #[Test]
    public function frame_mode_with_no_runtime_throws_early(): void
    {
        config(['webnubs.delivery.isolation' => 'frame']);
        $this->bindFrameEndpoint();
        PrebuiltSetRecord::where('kind', 'runtime')->delete();
        $this->app->forgetScopedInstances();

        $this->expectException(RuntimeNotInstalled::class);
        $this->page()->render(['a'], $this->request());
    }

    #[Test]
    public function a_malformed_envelope_refuses_its_placement_only(): void
    {
        $this->resolveEnvelopes([
            'a' => self::envelope('['.self::entry('one').']'),
            'broken' => '{"schemaVersion":"one","widgets":['.self::entry('one').']}',
        ]);

        [$broken, $good] = $this->page()->render(['broken', 'a'], $this->request())->placements();

        $this->assertNull($broken->block);
        $this->assertStringContainsString('schemaVersion', (string) $broken->message);
        $this->assertNotNull($good->block);
    }

    #[Test]
    public function a_refused_placement_is_given_no_token(): void
    {
        $before = \DB::table('webnubs_access_tokens')->count();

        $this->page()->render(['orphan', 'stale'], $this->request());

        $this->assertSame($before, \DB::table('webnubs_access_tokens')->count());
    }

    #[Test]
    public function the_boot_script_comes_from_the_active_player(): void
    {
        $player = PrebuiltSetRecord::where('kind', 'player')->firstOrFail()->manifest;

        $data = $this->page()->render(['a'], $this->request());

        $this->assertSame(self::ASSETS."/player/{$this->build('player')}/boot.js", $data->bootUrl());
        $this->assertSame($player['files']['boot.js'], $data->bootIntegrity());
        $this->assertSame($data->importMap()['imports']['@webnubs/player/adapter'], self::ASSETS."/player/{$this->build('player')}/adapter.js");
    }

    #[Test]
    public function the_page_has_its_nonce_and_its_policy(): void
    {
        $data = $this->page()->render(['a'], $this->request());

        $this->assertNotSame('', $data->nonce());
        $this->assertContains("'nonce-{$data->nonce()}'", $data->policy()['script-src']);
        $this->assertContains('blob:', $data->policy()['script-src']);
    }

    #[Test]
    public function no_player_installed_names_webnubs_player(): void
    {
        PrebuiltSetRecord::where('kind', 'player')->delete();
        $this->app->make(\WebNubs\Laravel\Delivery\Prebuilt\ActiveSets::class)->forget();
        $this->app->forgetScopedInstances();

        try {
            $this->page()->render(['a'], $this->request());
            $this->fail('expected PlayerNotInstalled');
        } catch (PlayerNotInstalled $e) {
            $this->assertStringContainsString('webnubs:player', $e->getMessage());
        }
    }

    #[Test]
    public function no_runtime_installed_names_webnubs_runtime(): void
    {
        PrebuiltSetRecord::where('kind', 'runtime')->delete();
        $this->app->forgetScopedInstances();

        $this->expectException(RuntimeNotInstalled::class);
        $this->expectExceptionMessage('webnubs:runtime');
        $this->page()->render(['a'], $this->request());
    }

    private function bindFrameEndpoint(): void
    {
        $this->app->instance(PlayerEndpoints::class, new class implements PlayerEndpoints
        {
            public function state(): string { return 'https://h.test/api/state'; }

            public function events(): string { return 'https://h.test/api/events'; }

            public function incidents(): string { return 'https://h.test/api/incidents'; }

            public function tokenRefresh(): string { return 'https://h.test/api/token'; }

            public function frame(string $contentId): string { return "https://h.test/frame/{$contentId}"; }

            public function hostRecord(): string { return 'https://h.test/api/host-record'; }

            public function result(): string { return 'https://h.test/api/result'; }
        });
        $this->app->forgetScopedInstances();
    }

    #[Test]
    public function frame_mode_gives_the_outer_page_a_frame_block_and_the_players_map_only(): void
    {
        config(['webnubs.delivery.isolation' => 'frame']);
        $this->bindFrameEndpoint();

        $data = $this->page()->render(['b'], $this->request(session: true));

        $block = $data->placements()[0]->block;
        $this->assertSame(['dataFormat', 'mode', 'frameUrl', 'title', 'hostOrigin', 'contentInstanceId', 'persistence'], array_keys($block));
        $this->assertSame('frame', $block['mode']);
        $this->assertSame('https://h.test/frame/b', $block['frameUrl']);
        $this->assertSame('b', $block['title']);
        $this->assertSame('b', $block['contentInstanceId']);
        $this->assertSame(rtrim(url('/'), '/'), $block['hostOrigin']);
        $this->assertSame('https://h.test/api/state', $block['persistence']['stateUrl']);
        $this->assertArrayNotHasKey('@webnubs/viewer', $data->importMap()['imports']);
        $this->assertSame(['@webnubs/player/adapter', '@webnubs/player/port-adapter', '@webnubs/player/embed'], array_keys($data->importMap()['imports']));
        $this->assertNotContains('blob:', $data->policy()['script-src']);
        $this->assertSame([rtrim(url('/'), '/')], $data->policy()['frame-src']);
    }

    #[Test]
    public function frame_mode_still_refuses_a_bad_placement_on_the_outer_page(): void
    {
        config(['webnubs.delivery.isolation' => 'frame']);
        $this->bindFrameEndpoint();

        $placements = $this->page()->render(['orphan', 'a'], $this->request())->placements();

        $this->assertNull($placements[0]->block);
        $this->assertNotNull($placements[0]->message);
        $this->assertNotNull($placements[1]->block);
    }

    #[Test]
    public function the_frame_document_has_the_content_the_frame_boot_and_no_persistence(): void
    {
        $player = PrebuiltSetRecord::where('kind', 'player')->firstOrFail()->manifest;

        $frame = $this->page()->frame('b');

        $this->assertSame(['dataFormat', 'origins', 'manifest', 'tokens', 'content', 'frame'], array_keys($frame['block']));
        $this->assertSame(1, $frame['block']['dataFormat']);
        $this->assertSame('b', $frame['block']['content']['contentInstanceId']);
        $this->assertSame(
            ['hostOrigin' => rtrim(url('/'), '/'), 'capacityBytes' => 65536, 'capacityProvenance' => 'webnubs-laravel-database', 'hostRecord' => true],
            $frame['block']['frame'],
        );
        $this->assertSame(self::ASSETS."/player/{$this->build('player')}/frame-boot.js", $frame['bootUrl']);
        $this->assertSame($player['files']['frame-boot.js'], $frame['bootIntegrity']);
        $this->assertArrayHasKey('@webnubs/viewer', $frame['importMap']['imports']);
        $this->assertSame($this->app->make(\WebNubs\Laravel\Delivery\Page\RuntimeImportMap::class)->forFrame(), $frame['importMap']);
        $this->assertNotSame('', $frame['nonce']);
    }

    #[Test]
    public function the_frame_document_refuses_a_module_that_is_not_installed(): void
    {
        $this->expectException(ModuleNotInstalled::class);

        $this->page()->frame('orphan');
    }

    #[Test]
    public function the_frame_document_refuses_content_the_resolver_does_not_know(): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('"nope"');

        $this->page()->frame('nope');
    }

    #[Test]
    public function a_refused_placement_carries_its_message_and_no_block(): void
    {
        $placement = Placement::refused('x', 'Because.');

        $this->assertNull($placement->block);
        $this->assertSame('Because.', $placement->message);
        $this->assertSame('x', $placement->contentId);
    }

    #[Test]
    public function a_block_encodes_for_an_inert_script_element(): void
    {
        $placement = Placement::block('x', ['config' => (object) [], 'text' => '</script><b>&']);

        $json = $placement->json();

        $this->assertStringNotContainsString('</script>', $json);
        $this->assertStringNotContainsString('<', $json);
        $this->assertSame('</script><b>&', json_decode($json, true)['text']);
        $this->assertSame('{}', json_encode(json_decode($json)->config));
    }
}
