<?php

namespace Tests\Feature\Grout;

use Database\Seeders\DemoContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * GROUT_ISOLATION=frame (the frame-isolation spec): the content page's player hands the content to
 * a sandboxed, opaque-origin frame document with its own policy. The package's own tests cover the
 * frame route and the policy in isolation (Delivery/Page/FrameRouteTest, PlayerPolicyTest); these
 * pin that this host's pages and routes carry them.
 */
class FrameModeTest extends TestCase
{
    use RefreshDatabase;

    private const INTEGRITY = 'sha256-ebfec892542704dd1f8683d2334f518ff2d491dec7f5d614e2bc643e19b7d6b9';

    private const ORIGIN = 'https://grout-host.test';

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(DemoContentSeeder::class);
        InstalledModule::create([
            'path' => 'widgets/webnubs-widget-mcq.js',
            'name' => 'test-'.basename('widgets/webnubs-widget-mcq.js', '.js'),
            'disk' => 'public',
            'externals' => [],
            'served_path' => Installer::servedPath('widgets/webnubs-widget-mcq.js', Integrity::parse(self::INTEGRITY)->digest),
            'integrity' => self::INTEGRITY,
            'title' => 'Multiple choice question',
        ]);
        config(['app.url' => self::ORIGIN]);
    }

    #[Test]
    public function the_frame_route_is_not_found_in_inline_mode(): void
    {
        config(['webnubs.delivery.isolation' => 'inline']);

        $this->get('/grout/frame/photosynthesis-demo')->assertNotFound();
    }

    #[Test]
    public function the_frame_document_has_its_own_policy_and_map_and_no_token(): void
    {
        config(['webnubs.delivery.isolation' => 'frame']);
        $response = $this->get(self::ORIGIN.'/grout/frame/photosynthesis-demo')->assertOk();
        $html = $response->getContent();

        $csp = $response->headers->get('Content-Security-Policy');
        $this->assertSame(1, preg_match("/'nonce-([^']+)'/", $csp, $nonce));
        $o = self::ORIGIN;
        $this->assertSame(
            "sandbox allow-scripts; default-src 'none'; script-src {$o} blob: 'nonce-{$nonce[1]}'; "
            ."style-src {$o} 'nonce-{$nonce[1]}'; img-src {$o} data:; media-src {$o}; connect-src {$o}; "
            ."base-uri 'none'; form-action 'none'; frame-ancestors {$o}",
            $csp,
        );

        $this->assertSame(1, preg_match('/<script type="importmap" nonce="([^"]+)">(.*?)<\/script>/s', $html, $map));
        $this->assertSame($nonce[1], $map[1]);
        $imports = array_keys(json_decode($map[2], true, flags: JSON_THROW_ON_ERROR)['imports']);
        $this->assertSame(
            [
                ...array_keys(self::runtimeManifest()['imports']),
                '@webnubs/viewer',
                '@webnubs/player/adapter',
                '@webnubs/player/port-adapter',
                '@webnubs/player/embed',
            ],
            $imports,
        );

        $data = $this->jsonBlock($html);
        $this->assertSame(['dataFormat', 'origins', 'manifest', 'tokens', 'content', 'frame'], array_keys($data));
        $this->assertSame(self::ORIGIN, $data['frame']['hostOrigin']);
        $this->assertSame(65536, $data['frame']['capacityBytes']);
        $this->assertStringNotContainsString('grt_', $html);
        $this->assertStringNotContainsString('persistence', $html);

        $this->assertStringContainsString('<html lang="en">', $html);
        $this->assertSame(1, substr_count($html, '<main'));
        $this->assertSame(1, substr_count($html, '<h1'));
        $this->assertMatchesRegularExpression('#src="[^"]+/grout/player/[0-9a-f]{16}/frame-boot\.js"#', $html);
    }

    #[Test]
    public function the_outer_page_in_frame_mode_embeds_and_runs_no_viewer(): void
    {
        config(['webnubs.delivery.isolation' => 'frame']);
        $response = $this->get(self::ORIGIN.'/content/photosynthesis-demo')->assertOk();
        $html = $response->getContent();
        $csp = $response->headers->get('Content-Security-Policy');

        $this->assertSame(1, preg_match_all('/<script type="importmap" nonce="[^"]+">(.*?)<\/script>/s', $html, $maps));
        $outer = json_decode($maps[1][0], true, flags: JSON_THROW_ON_ERROR);
        $this->assertSame(['@webnubs/player/adapter', '@webnubs/player/port-adapter', '@webnubs/player/embed'], array_keys($outer['imports']));
        $this->assertEqualsCanonicalizing(array_values($outer['imports']), array_keys($outer['integrity']));
        $this->assertStringNotContainsString('blob:', $csp);
        $this->assertStringContainsString('frame-src '.self::ORIGIN, $csp);
        $this->assertSame(1, preg_match("/script-src 'self' 'nonce-[^']+'/", $csp));

        $embed = $this->jsonBlock($html);
        $this->assertSame(['dataFormat', 'mode', 'frameUrl', 'title', 'hostOrigin', 'contentInstanceId', 'persistence'], array_keys($embed));
        $this->assertSame('frame', $embed['mode']);
        $this->assertSame(route('grout.frame', 'photosynthesis-demo'), $embed['frameUrl']);
        $this->assertSame(self::ORIGIN, $embed['hostOrigin']);
        $this->assertSame('photosynthesis-demo', $embed['contentInstanceId']);
        $this->assertSame(url('/grout/state'), $embed['persistence']['stateUrl']);
        $this->assertMatchesRegularExpression('/\Agrt_[A-Za-z0-9_-]{43}\z/', $embed['persistence']['token']);
        $this->assertSame(1, preg_match('#<main>.*data-grout-viewer.*</main>#s', $html));
    }

    #[Test]
    public function the_host_origin_is_the_one_the_page_is_served_from_not_a_stale_app_url(): void
    {
        // Herd serves https while APP_URL says http: every URL the page carries, the frame's
        // policy, and the origin the embedder checks must agree with each other.
        config(['webnubs.delivery.isolation' => 'frame', 'app.url' => 'http://grout-host.test']);

        $embed = $this->jsonBlock($this->get('https://grout-host.test/content/photosynthesis-demo')->assertOk()->getContent());
        $this->assertSame('https://grout-host.test', $embed['hostOrigin']);
        $this->assertStringStartsWith('https://grout-host.test/', $embed['frameUrl']);

        $frame = $this->get('https://grout-host.test/grout/frame/photosynthesis-demo')->assertOk();
        $this->assertStringContainsString('script-src https://grout-host.test blob:', $frame->headers->get('Content-Security-Policy'));
        $this->assertSame('https://grout-host.test', $this->jsonBlock($frame->getContent())['frame']['hostOrigin']);
    }

    #[Test]
    public function inline_mode_is_unchanged(): void
    {
        config(['webnubs.delivery.isolation' => 'inline']);
        $response = $this->get('/content/photosynthesis-demo')->assertOk();

        $this->assertStringContainsString('<script type="importmap"', $response->getContent());
        $this->assertStringContainsString('blob:', $response->headers->get('Content-Security-Policy'));
        // Inline mode frames no document of this host's; it frames only the providers a widget
        // needs, which grout-host configures as the video widget's YouTube origin.
        $this->assertStringContainsString('frame-src https://www.youtube-nocookie.com', $response->headers->get('Content-Security-Policy'));
        $this->assertStringNotContainsString('frame-src https://www.youtube-nocookie.com ', $response->headers->get('Content-Security-Policy'));
        $this->assertStringNotContainsString('"mode":"frame"', $response->getContent());
    }

    /** @return array<string, mixed> the placement's data block */
    private function jsonBlock(string $html): array
    {
        $this->assertSame(1, preg_match('/<script type="application\/json" data-grout-data>(.*?)<\/script>/s', $html, $m), 'no data block');

        return json_decode($m[1], true, flags: JSON_THROW_ON_ERROR);
    }
}
