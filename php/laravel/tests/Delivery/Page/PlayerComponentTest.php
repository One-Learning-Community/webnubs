<?php

namespace Tests\Delivery\Page;

use Illuminate\Support\Facades\Blade;
use PHPUnit\Framework\Attributes\Test;
use Tests\Delivery\Fixtures\FixedLearnerResolver;
use Tests\Delivery\Http\DeliveryTestCase;
use WebNubs\Laravel\Delivery\Learner\LearnerResolver;
use WebNubs\Laravel\Delivery\Models\AccessTokenRecord;

/** `<x-webnubs::player>` and `<x-webnubs::player-head>`: the markup contract the player reads. */
final class PlayerComponentTest extends DeliveryTestCase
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
            'evil' => self::envelope('['.self::entry('one', config: '{"q":"</script><script>alert(1)</script>"}').']'),
            'stale' => self::envelope('['.self::entry('one', configVersion: 9).']'),
        ]);
    }

    protected function tearDown(): void
    {
        $this->tearDownDistributionRoots();
        parent::tearDown();
    }

    /** @param array<string, mixed> $data */
    private function render(string $template, array $data = []): string
    {
        return Blade::render($template, $data);
    }

    #[Test]
    public function the_player_alone_writes_the_map_the_placements_and_the_boot_script_in_order(): void
    {
        $html = $this->render('<x-webnubs::player :contents="[\'a\', \'b\']" />');

        $this->assertSame(1, substr_count($html, 'type="importmap"'));
        $this->assertSame(2, substr_count($html, 'data-grout-placement'));
        $this->assertSame(2, substr_count($html, 'data-grout-viewer'));
        $map = strpos($html, 'type="importmap"');
        $first = strpos($html, 'data-grout-placement');
        $boot = strpos($html, 'type="module"');
        $this->assertLessThan($first, $map);
        $this->assertLessThan($boot, strrpos($html, 'data-grout-placement'));

        $this->assertSame(1, preg_match('/<script type="importmap" nonce="([^"]+)">(.*?)<\/script>/s', $html, $m));
        $imports = json_decode($m[2], true, flags: JSON_THROW_ON_ERROR);
        $this->assertArrayHasKey('@webnubs/viewer', $imports['imports']);
        $this->assertArrayNotHasKey('scopes', $imports);

        $blocks = $this->blocks($html);
        $this->assertCount(2, $blocks);
        $this->assertSame(1, $blocks[0]['dataFormat']);
        $this->assertSame('inline', $blocks[0]['mode']);
        $this->assertStringNotContainsString(self::LEARNER, $html);
    }

    #[Test]
    public function boot_script_carries_integrity(): void
    {
        $html = $this->render('<x-webnubs::player :contents="[\'a\']" />');

        $this->assertSame(1, preg_match('/<script type="module"[^>]*>/', $html, $tag));
        $this->assertMatchesRegularExpression('#src="https://app.test/grout/player/[0-9a-f]{16}/boot.js"#', $tag[0]);
        $this->assertMatchesRegularExpression('/integrity="sha384-[^"]+"/', $tag[0]);
        $this->assertSame(1, preg_match('/<script type="importmap" nonce="([^"]+)"/', $html, $nonce));
        $this->assertStringContainsString('nonce="'.$nonce[1].'"', $tag[0]);
    }

    #[Test]
    public function the_head_then_the_player_share_one_map_and_one_set_of_tokens(): void
    {
        $html = $this->render('<head><x-webnubs::player-head :contents="[\'a\', \'b\']" /></head><body><x-webnubs::player :contents="[\'a\', \'b\']" /></body>');

        $this->assertSame(1, substr_count($html, 'type="importmap"'));
        $this->assertLessThan(strpos($html, '<body>'), strpos($html, 'type="importmap"'));
        $this->assertSame(2, AccessTokenRecord::count(), 'the head and the player render once, not twice');
        $this->assertSame(2, substr_count($html, 'data-grout-placement'));
        $this->assertSame(1, substr_count($html, 'type="module"'));
    }

    #[Test]
    public function the_player_before_the_head_still_writes_one_map_ahead_of_every_module_script(): void
    {
        $html = $this->render('<x-webnubs::player :contents="[\'a\']" /><x-webnubs::player-head :contents="[\'a\']" />');

        $this->assertSame(1, substr_count($html, 'type="importmap"'));
        $this->assertLessThan(strpos($html, 'type="module"'), strpos($html, 'type="importmap"'));
        $this->assertSame(1, AccessTokenRecord::count());
    }

    #[Test]
    public function the_head_writes_the_map_and_nothing_else(): void
    {
        $html = $this->render('<x-webnubs::player-head :contents="[\'a\']" />');

        $this->assertSame(1, substr_count($html, 'type="importmap"'));
        $this->assertStringNotContainsString('data-grout', $html);
        $this->assertStringNotContainsString('type="module"', $html);
    }

    #[Test]
    public function author_text_cannot_close_the_script(): void
    {
        $html = $this->render('<x-webnubs::player :contents="[\'evil\']" />');

        $this->assertStringNotContainsString('<script>alert(1)', $html);
        $this->assertStringNotContainsString('</script><script>', $html);
        $this->assertStringContainsString('\\u003C/script\\u003E\\u003Cscript\\u003Ealert(1)\\u003C/script\\u003E', $html);
        $this->assertSame('</script><script>alert(1)</script>', $this->blocks($html)[0]['content']['widgets'][0]['config']['q']);
    }

    #[Test]
    public function a_refused_placement_says_why_in_its_own_status_and_has_no_block(): void
    {
        $html = $this->render('<x-webnubs::player :contents="[\'a\', \'stale\']" />');

        $this->assertSame(2, substr_count($html, 'data-grout-placement'));
        $this->assertCount(1, $this->blocks($html));
        $this->assertSame(1, preg_match('/<p data-grout-status data-ok="false">([^<]*)<\/p>/', $html, $status));
        $this->assertStringContainsString('9', html_entity_decode($status[1]));
        $this->assertSame(1, substr_count($html, 'booting…'));
    }

    #[Test]
    public function a_script_that_fails_to_load_is_reported_in_every_status(): void
    {
        $html = $this->render('<x-webnubs::player :contents="[\'a\']" />');

        $this->assertStringContainsString("document.addEventListener('error'", $html);
        $this->assertStringContainsString('boot failed: boot.js did not load', $html);
        $this->assertLessThan(strpos($html, 'type="module"'), strpos($html, "addEventListener('error'"));
    }

    #[Test]
    public function frame_mode_writes_the_outer_map_and_one_frame_placement_per_id(): void
    {
        config(['webnubs.delivery.isolation' => 'frame']);
        $html = $this->render('<x-webnubs::player :contents="[\'a\', \'b\']" />');

        $this->assertSame(1, preg_match('/<script type="importmap"[^>]*>(.*?)<\/script>/s', $html, $m));
        $imports = array_keys(json_decode($m[1], true, flags: JSON_THROW_ON_ERROR)['imports']);
        $this->assertNotContains('@webnubs/viewer', $imports);
        $this->assertContains('@webnubs/player/embed', $imports);

        $blocks = $this->blocks($html);
        $this->assertCount(2, $blocks);
        $this->assertSame('frame', $blocks[0]['mode']);
        $this->assertStringEndsWith('/webnubs/frame/a', $blocks[0]['frameUrl']);
        $this->assertArrayNotHasKey('content', $blocks[0]);
    }

    #[Test]
    public function the_middleware_set_the_policy_header_from_the_directives(): void
    {
        \Illuminate\Support\Facades\Route::middleware(['web', \WebNubs\Laravel\Delivery\Http\Middleware\PlayerPolicyHeader::class])
            ->get('/page', fn () => Blade::render('<x-webnubs::player :contents="[\'a\']" />'));

        $response = $this->get('/page')->assertOk();
        $csp = $response->headers->get('Content-Security-Policy');

        $this->assertSame(1, preg_match("/script-src 'self' blob: 'nonce-([^']+)'/", $csp, $nonce));
        $this->assertStringContainsString('nonce="'.$nonce[1].'"', $response->getContent());
        $this->assertStringNotContainsString('sandbox', $csp);
    }

    #[Test]
    public function the_inline_parameter_keeps_blob_under_frame_isolation_and_bare_does_not(): void
    {
        config(['webnubs.delivery.isolation' => 'frame']);
        $header = \WebNubs\Laravel\Delivery\Http\Middleware\PlayerPolicyHeader::class;
        \Illuminate\Support\Facades\Route::middleware(['web', $header.':inline'])->get('/editor', fn () => 'editor');
        \Illuminate\Support\Facades\Route::middleware(['web', $header])->get('/learner', fn () => 'learner');

        $this->assertStringContainsString("script-src 'self' blob:", $this->get('/editor')->headers->get('Content-Security-Policy'));
        $learner = $this->get('/learner')->headers->get('Content-Security-Policy');
        $this->assertStringNotContainsString('blob:', $learner);
        $this->assertStringContainsString('frame-src', $learner);
    }

    /** @return list<array<string, mixed>> */
    private function blocks(string $html): array
    {
        preg_match_all('/<script type="application\/json" data-grout-data>(.*?)<\/script>/s', $html, $m);

        return array_map(fn ($json) => json_decode($json, true, flags: JSON_THROW_ON_ERROR), $m[1]);
    }
}
