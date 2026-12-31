<?php

namespace Tests\Delivery\Page;

use Illuminate\Support\Facades\Blade;
use Illuminate\Support\Facades\Route;
use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Delivery\Http\Middleware\PlayerPolicyHeader;

/** `<x-webnubs::editor-head />`: the import map an editor page's preview needs. No resolver is bound here, on purpose. */
final class EditorHeadTest extends PackageTestCase
{
    use PreparesPages;

    protected function setUp(): void
    {
        parent::setUp();
        $this->preparePages(player: false);
    }

    protected function tearDown(): void
    {
        $this->tearDownDistributionRoots();
        parent::tearDown();
    }

    #[Test]
    public function it_prints_one_import_map_under_the_pages_own_nonce(): void
    {
        Route::middleware(PlayerPolicyHeader::class.':inline')->get('/edit', fn () => Blade::render('<head><x-webnubs::editor-head /></head>'));

        $response = $this->get('/edit')->assertOk();

        $this->assertSame(1, preg_match_all('/<script type="importmap" nonce="([^"]+)">(.*?)<\/script>/s', $response->getContent(), $m));
        $this->assertStringContainsString("'nonce-{$m[1][0]}'", $response->headers->get('Content-Security-Policy'));
        $this->assertArrayHasKey('@webnubs/viewer', json_decode($m[2][0], true, flags: JSON_THROW_ON_ERROR)['imports']);
        $this->assertStringNotContainsString('type="module"', $response->getContent());
    }
}
