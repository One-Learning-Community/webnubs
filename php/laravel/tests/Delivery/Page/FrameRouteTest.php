<?php

namespace Tests\Delivery\Page;

use Illuminate\Support\Facades\Blade;
use Illuminate\Support\Facades\Log;
use PHPUnit\Framework\Attributes\Test;
use Tests\Delivery\Fixtures\FixedLearnerResolver;
use Tests\Delivery\Http\DeliveryTestCase;
use WebNubs\Laravel\Delivery\Learner\LearnerResolver;
use WebNubs\Laravel\Delivery\Models\AccessTokenRecord;

/** GET /webnubs/frame/{content}: the sandboxed document the viewer runs in, in frame isolation. */
final class FrameRouteTest extends DeliveryTestCase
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
            'a' => self::envelope('['.self::entry('one', config: '{"q":"</script>x"}').']'),
            'stale' => self::envelope('['.self::entry('one', configVersion: 9).']'),
            'orphan' => self::envelope('['.self::entry('one', 'widgets/gone.js').']'),
            'titled' => self::envelope('['.self::entry('one').']'),
        ], ['titled' => 'Photo <b>synthesis</b>']);
        config(['webnubs.delivery.isolation' => 'frame']);
    }

    protected function tearDown(): void
    {
        $this->tearDownDistributionRoots();
        parent::tearDown();
    }

    #[Test]
    public function inline_isolation_has_no_frame(): void
    {
        config(['webnubs.delivery.isolation' => 'inline']);

        $this->get('/webnubs/frame/a')->assertNotFound();
    }

    #[Test]
    public function an_unknown_content_id_is_not_found(): void
    {
        $this->get('/webnubs/frame/nope')->assertNotFound();
    }

    #[Test]
    public function the_route_is_named_under_the_prefix(): void
    {
        $this->assertSame(url('/webnubs/frame/a'), route('webnubs.frame', ['content' => 'a']));
    }

    #[Test]
    public function frame_policy_is_sandboxed(): void
    {
        $response = $this->get('/webnubs/frame/a')->assertOk();
        $csp = $response->headers->get('Content-Security-Policy');
        $origin = rtrim(url('/'), '/');

        $this->assertStringContainsString('sandbox allow-scripts', $csp);
        $this->assertStringContainsString("frame-ancestors {$origin}", $csp);
        $this->assertStringContainsString("default-src 'none'", $csp);
        $this->assertSame(1, preg_match("/'nonce-([^']+)'/", $csp, $nonce));
        $this->assertStringContainsString('<script type="importmap" nonce="'.$nonce[1].'">', $response->getContent());
        $this->assertStringContainsString('<style nonce="'.$nonce[1].'">', $response->getContent());
    }

    #[Test]
    public function frame_document_has_no_token_or_endpoint(): void
    {
        $html = $this->get('/webnubs/frame/a')->assertOk()->getContent();

        $this->assertStringNotContainsString('grt_', $html);
        $this->assertStringNotContainsString('persistence', $html);
        $this->assertStringNotContainsString('/webnubs/state', $html);
        $this->assertStringNotContainsString('/webnubs/events', $html);
        $this->assertStringNotContainsString('/webnubs/tokens', $html);
        $this->assertStringNotContainsString(self::LEARNER, $html);
        $this->assertSame(0, AccessTokenRecord::count());
    }

    #[Test]
    public function frame_document_holds_one_placement_with_the_frame_block_and_the_frame_boot(): void
    {
        $html = $this->get('/webnubs/frame/a')->assertOk()->getContent();

        $this->assertStringContainsString('<html lang="en">', $html);
        $this->assertSame(1, substr_count($html, '<main'));
        $this->assertSame(1, substr_count($html, 'data-grout-placement'));
        $this->assertSame(1, substr_count($html, 'data-grout-viewer'));
        $this->assertSame(1, substr_count($html, '<p data-grout-status'));
        $this->assertSame(1, substr_count($html, 'id="grout-end"'));

        $this->assertSame(1, preg_match('/<script type="application\/json" data-grout-data>(.*?)<\/script>/s', $html, $m));
        $block = json_decode($m[1], true, flags: JSON_THROW_ON_ERROR);
        $this->assertSame(['dataFormat', 'origins', 'manifest', 'tokens', 'content', 'frame'], array_keys($block));
        $this->assertSame(rtrim(url('/'), '/'), $block['frame']['hostOrigin']);
        $this->assertSame(65536, $block['frame']['capacityBytes']);
        $this->assertSame('</script>x', $block['content']['widgets'][0]['config']['q']);

        $this->assertSame(1, preg_match('/<script type="module"[^>]*>/', $html, $tag));
        $this->assertMatchesRegularExpression('#src="https://app.test/grout/player/[0-9a-f]{16}/frame-boot.js"#', $tag[0]);
        $this->assertMatchesRegularExpression('/integrity="sha384-[^"]+"/', $tag[0]);

        $this->assertSame(1, preg_match('/<script type="importmap"[^>]*>(.*?)<\/script>/s', $html, $map));
        $imports = json_decode($map[1], true, flags: JSON_THROW_ON_ERROR)['imports'];
        $this->assertArrayHasKey('@webnubs/viewer', $imports);
        $this->assertArrayHasKey('@webnubs/player/port-adapter', $imports);
    }

    #[Test]
    public function every_style_block_carries_the_nonce_and_none_is_inline(): void
    {
        $response = $this->get('/webnubs/frame/a')->assertOk();
        $html = $response->getContent();
        preg_match("/'nonce-([^']+)'/", $response->headers->get('Content-Security-Policy'), $nonce);

        preg_match_all('/<style\b[^>]*>/', $html, $tags);
        $this->assertNotEmpty($tags[0]);
        foreach ($tags[0] as $tag) {
            $this->assertStringContainsString('nonce="'.$nonce[1].'"', $tag);
        }
        $this->assertStringNotContainsString("'unsafe-inline'", $response->headers->get('Content-Security-Policy'));
        $this->assertDoesNotMatchRegularExpression('/\sstyle="/', $html);
    }

    #[Test]
    public function content_the_frame_would_refuse_is_not_found_rather_than_a_blank_frame(): void
    {
        $this->get('/webnubs/frame/stale')->assertNotFound();
    }

    #[Test]
    public function every_style_block_in_the_package_views_carries_a_nonce_and_none_is_an_attribute(): void
    {
        $checked = 0;
        foreach (new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator(__DIR__.'/../../../resources/views')) as $file) {
            if (! str_ends_with($file->getFilename(), '.blade.php')) {
                continue;
            }
            $source = file_get_contents($file->getPathname());
            preg_match_all('/<style\b[^>]*>/', $source, $tags);
            foreach ($tags[0] as $tag) {
                $checked++;
                $this->assertMatchesRegularExpression('/\bnonce="/', $tag, $file->getPathname());
            }
            $this->assertDoesNotMatchRegularExpression('/\sstyle="/', $source, $file->getPathname());
        }
        $this->assertGreaterThan(0, $checked);
    }

    #[Test]
    public function a_title_shows_in_the_frames_title_and_heading_and_in_the_outer_block(): void
    {
        $html = $this->get('/webnubs/frame/titled')->assertOk()->getContent();

        $this->assertStringContainsString('<title>Photo &lt;b&gt;synthesis&lt;/b&gt;</title>', $html);
        $this->assertStringContainsString('<h1 class="grout-clip">Photo &lt;b&gt;synthesis&lt;/b&gt;</h1>', $html);

        $outer = Blade::render('<x-webnubs::player :contents="[\'titled\']" />');
        preg_match('/data-grout-data>(.*?)<\/script>/s', $outer, $m);
        $this->assertSame('Photo <b>synthesis</b>', json_decode($m[1], true)['title']);
    }

    #[Test]
    public function without_a_title_the_id_is_used_in_both_places(): void
    {
        $html = $this->get('/webnubs/frame/a')->assertOk()->getContent();
        $this->assertStringContainsString('<title>a</title>', $html);
        $this->assertStringContainsString('<h1 class="grout-clip">a</h1>', $html);

        $outer = Blade::render('<x-webnubs::player :contents="[\'a\']" />');
        preg_match('/data-grout-data>(.*?)<\/script>/s', $outer, $m);
        $this->assertSame('a', json_decode($m[1], true)['title']);
    }

    #[Test]
    public function a_missing_module_is_not_found_and_logged_with_its_reason(): void
    {
        Log::spy();

        $this->get('/webnubs/frame/orphan')->assertNotFound();

        Log::shouldHaveReceived('info')->once()->withArgs(fn ($message, $context) => $context === ['content' => 'orphan'] && str_contains($message, 'widgets/gone.js'));
    }
}
