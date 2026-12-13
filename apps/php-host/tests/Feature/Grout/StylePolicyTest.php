<?php

namespace Tests\Feature\Grout;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use PHPUnit\Framework\Attributes\Test;
use Tests\Feature\Grout\Concerns\AuthorsContent;
use Tests\TestCase;
use WebNubs\Laravel\Delivery\Http\Middleware\PlayerPolicyHeader;

/**
 * The style policy: no 'unsafe-inline' for styles anywhere, and the host's own <style> blocks
 * admitted by the response's nonce.
 *
 * The viewer no longer needs inline styles: it renders inside its own shadow root and adopts
 * a constructed stylesheet there, which a content security policy does not govern. So the
 * only inline styles left are this host's own, and those carry the nonce the header names.
 */
class StylePolicyTest extends TestCase
{
    use AuthorsContent;
    use RefreshDatabase;

    private const ORIGIN = 'https://grout-host.test';

    protected function setUp(): void
    {
        parent::setUp();

        $this->setUpAuthoring();
        $this->authorWorld();
    }

    protected function tearDown(): void
    {
        $this->tearDownAuthoring();

        parent::tearDown();
    }

    #[Test]
    public function every_page_admits_its_own_styles_by_nonce_and_nothing_inline(): void
    {
        foreach ([
            '/',
            '/content/photosynthesis-demo',
            '/operator/content/photosynthesis-demo',
            '/author',
            '/author/content/photosynthesis-demo',
            '/author/content/photosynthesis-demo/widgets/photosynthesis-inputs',
        ] as $uri) {
            $response = $this->get($uri)->assertOk();
            $this->assertStyleAdmittedByNonce($response->headers->get('Content-Security-Policy'), $response->getContent(), $uri);
        }
    }

    #[Test]
    public function the_framed_page_and_its_frame_document_are_strict_too(): void
    {
        config(['webnubs.delivery.isolation' => 'frame']);

        foreach (['/content/photosynthesis-demo', '/grout/frame/photosynthesis-demo'] as $uri) {
            $response = $this->get(self::ORIGIN.$uri)->assertOk();
            $this->assertStyleAdmittedByNonce($response->headers->get('Content-Security-Policy'), $response->getContent(), $uri);
        }
    }

    #[Test]
    public function under_frame_isolation_authoring_pages_keep_blob_and_the_learner_page_does_not(): void
    {
        config(['webnubs.delivery.isolation' => 'frame']);

        foreach (['/author/content/photosynthesis-demo/widgets/photosynthesis-inputs', '/author/content/photosynthesis-demo', '/author/widgets'] as $uri) {
            $this->assertStringContainsString("script-src 'self' blob:", $this->get($uri)->assertOk()->headers->get('Content-Security-Policy'), $uri);
        }
        $this->assertStringNotContainsString('blob:', $this->get('/content/photosynthesis-demo')->assertOk()->headers->get('Content-Security-Policy'));
    }

    #[Test]
    public function error_pages_admit_their_styles_by_nonce(): void
    {
        // Laravel renders an error through its own views, whose <style> blocks carry no nonce
        // unless the app publishes its own copies. Inside the policy's route group those blocks
        // are refused, and the person sees an unstyled error page.
        config(['app.debug' => false]);
        Route::middleware(['web', PlayerPolicyHeader::class])
            ->get('/__style-policy-boom', fn () => throw new \RuntimeException('boom'));

        foreach (['/content/no-such-content' => 404, '/__style-policy-boom' => 500] as $uri => $status) {
            $response = $this->get($uri)->assertStatus($status);
            $html = $response->getContent();
            $this->assertMatchesRegularExpression('/<style\b/', $html, "$uri: rendered no style block to check");

            // A 404 raised by route binding may leave before the policy middleware runs. Then
            // no policy governs the page and its styles apply as they are.
            $csp = $response->headers->get('Content-Security-Policy');
            if ($csp !== null) {
                $this->assertStyleAdmittedByNonce($csp, $html, $uri);
            }
        }
    }

    #[Test]
    public function every_style_block_in_the_views_carries_a_nonce(): void
    {
        $files = new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator(resource_path('views')));
        $checked = 0;
        foreach ($files as $file) {
            if (! str_ends_with($file->getFilename(), '.blade.php')) {
                continue;
            }
            $source = file_get_contents($file->getPathname());
            preg_match_all('/<style\b[^>]*>/', $source, $tags);
            foreach ($tags[0] as $tag) {
                $checked++;
                $this->assertMatchesRegularExpression('/\bnonce="/', $tag, $file->getPathname());
            }
            $this->assertDoesNotMatchRegularExpression('/\sstyle="/', $source, $file->getPathname().' carries a style attribute');
        }
        $this->assertGreaterThan(0, $checked, 'found no style block to check');
    }

    private function assertStyleAdmittedByNonce(?string $csp, string $html, string $uri): void
    {
        $this->assertNotNull($csp, "$uri sent no policy");
        $this->assertSame(1, preg_match("/'nonce-([^']+)'/", $csp, $nonce), "$uri: no nonce in the policy");

        $styleSrc = collect(explode(';', $csp))->map(fn ($d) => trim($d))
            ->first(fn ($d) => str_starts_with($d, 'style-src '));
        $this->assertNotNull($styleSrc, "$uri: no style-src");
        $this->assertStringNotContainsString('unsafe-inline', $styleSrc, $uri);
        $this->assertStringContainsString("'nonce-{$nonce[1]}'", $styleSrc, $uri);

        preg_match_all('/<style\b[^>]*>/', $html, $tags);
        foreach ($tags[0] as $tag) {
            $this->assertStringContainsString('nonce="'.$nonce[1].'"', $tag, "$uri: a style block the policy will refuse");
        }
    }
}
