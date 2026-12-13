<?php

namespace Tests\Feature\Grout;

use App\Grout\Viewer\HostAsset;
use Database\Seeders\DemoContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * GROUT_ISOLATION=frame (the frame-isolation spec): the content page becomes grout-embed.js's first
 * customer, and the viewer runs in a sandboxed, opaque-origin frame document with its own policy.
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
        config(['grout.isolation' => 'inline']);

        $this->get('/content/photosynthesis-demo/frame')->assertNotFound();
    }

    #[Test]
    public function the_frame_document_has_its_own_policy_and_map_and_no_token(): void
    {
        config(['grout.isolation' => 'frame']);
        $response = $this->get(self::ORIGIN.'/content/photosynthesis-demo/frame')->assertOk();
        $html = $response->getContent();

        $csp = $response->headers->get('Content-Security-Policy');
        $this->assertSame(1, preg_match("/'nonce-([^']+)'/", $csp, $nonce));
        $o = self::ORIGIN;
        $this->assertSame(
            "sandbox allow-scripts; default-src 'none'; script-src {$o} blob: 'nonce-{$nonce[1]}'; "
            ."style-src {$o} 'nonce-{$nonce[1]}'; img-src {$o} data:; connect-src {$o}; "
            ."base-uri 'none'; form-action 'none'; frame-ancestors {$o}",
            $csp,
        );

        $this->assertSame(1, preg_match('/<script type="importmap" nonce="([^"]+)">(.*?)<\/script>/s', $html, $map));
        $this->assertSame($nonce[1], $map[1]);
        $imports = array_keys(json_decode($map[2], true, flags: JSON_THROW_ON_ERROR)['imports']);
        $this->assertSame(
            [...array_keys(self::runtimeManifest()['imports']), '@webnubs/viewer', 'grout-host/adapter', 'grout-host/port-adapter'],
            $imports,
        );

        $data = $this->jsonBlock($html, 'grout-data');
        $this->assertSame(['origins', 'manifest', 'tokens', 'content', 'frame'], array_keys($data));
        $this->assertSame(self::ORIGIN, $data['frame']['hostOrigin']);
        $this->assertSame(65536, $data['frame']['capacityBytes']);
        $this->assertStringNotContainsString('grt_', $html);
        $this->assertStringNotContainsString('persistence', $html);

        $this->assertStringContainsString('<html lang="en">', $html);
        $this->assertSame(1, substr_count($html, '<main'));
        $this->assertSame(1, substr_count($html, '<h1'));
        $this->assertStringContainsString('src="'.app(HostAsset::class)->url('frame-boot.js').'"', $html);
    }

    #[Test]
    public function the_outer_page_in_frame_mode_embeds_and_runs_no_viewer(): void
    {
        config(['grout.isolation' => 'frame']);
        file_put_contents("{$this->runtimeRoot}/public/runtime/".self::RUNTIME_BUILD.'/grout-embed.js', "export {};\n");
        $response = $this->get(self::ORIGIN.'/content/photosynthesis-demo')->assertOk();
        $html = $response->getContent();
        $csp = $response->headers->get('Content-Security-Policy');

        $this->assertSame(1, preg_match_all('/<script type="importmap" nonce="[^"]+">(.*?)<\/script>/s', $html, $maps));
        $outer = json_decode($maps[1][0], true, flags: JSON_THROW_ON_ERROR);
        $this->assertSame(['grout-embed'], array_keys($outer['imports']));
        $this->assertSame([$outer['imports']['grout-embed']], array_keys($outer['integrity']));
        $this->assertStringNotContainsString('blob:', $csp);
        $this->assertStringContainsString('frame-src '.self::ORIGIN, $csp);
        $this->assertSame(1, preg_match("/script-src 'self' 'nonce-[^']+'/", $csp));

        $embed = $this->jsonBlock($html, 'grout-embed');
        $this->assertSame(route('content.frame', 'photosynthesis-demo'), $embed['frameUrl']);
        $this->assertStringEndsWith('/runtime/'.self::RUNTIME_BUILD.'/grout-embed.js', $embed['embedUrl']);
        $this->assertSame(self::ORIGIN, $embed['hostOrigin']);
        $this->assertSame('photosynthesis-demo', $embed['contentInstanceId']);
        $this->assertMatchesRegularExpression('/\Agrt_[A-Za-z0-9_-]{43}\z/', $embed['persistence']['token']);
        $this->assertStringContainsString('src="'.app(HostAsset::class)->url('embed-page.js').'"', $html);
        $this->assertSame(1, preg_match('#<main>.*<div id="viewer"></div>.*</main>#s', $html));
    }

    #[Test]
    public function the_host_origin_is_the_one_the_page_is_served_from_not_a_stale_app_url(): void
    {
        // Herd serves https while APP_URL says http: every URL the page carries, the frame's
        // policy, and the origin the embedder checks must agree with each other.
        config(['grout.isolation' => 'frame', 'app.url' => 'http://grout-host.test']);

        $embed = $this->jsonBlock($this->get('https://grout-host.test/content/photosynthesis-demo')->assertOk()->getContent(), 'grout-embed');
        $this->assertSame('https://grout-host.test', $embed['hostOrigin']);
        $this->assertStringStartsWith('https://grout-host.test/', $embed['frameUrl']);

        $frame = $this->get('https://grout-host.test/content/photosynthesis-demo/frame')->assertOk();
        $this->assertStringContainsString('script-src https://grout-host.test blob:', $frame->headers->get('Content-Security-Policy'));
        $this->assertSame('https://grout-host.test', $this->jsonBlock($frame->getContent(), 'grout-data')['frame']['hostOrigin']);
    }

    #[Test]
    public function inline_mode_is_unchanged(): void
    {
        config(['grout.isolation' => 'inline']);
        $response = $this->get('/content/photosynthesis-demo')->assertOk();

        $this->assertStringContainsString('<script type="importmap"', $response->getContent());
        $this->assertStringContainsString('blob:', $response->headers->get('Content-Security-Policy'));
        $this->assertStringNotContainsString('frame-src', $response->headers->get('Content-Security-Policy'));
        $this->assertStringNotContainsString('id="grout-embed"', $response->getContent());
    }

    /** @return array<string, mixed> */
    private function jsonBlock(string $html, string $id): array
    {
        $this->assertSame(1, preg_match('/<script type="application\/json" id="'.$id.'">(.*?)<\/script>/s', $html, $m), "no {$id} block");

        return json_decode($m[1], true, flags: JSON_THROW_ON_ERROR);
    }
}
