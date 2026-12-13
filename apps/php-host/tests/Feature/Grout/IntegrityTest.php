<?php

namespace Tests\Feature\Grout;

use Database\Seeders\DemoContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Tests\Support\PrebuiltFixtures;
use Tests\TestCase;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * INTEGRITY-004: every module grout-host's pages tell the browser to load carries SHA-384 integrity
 * of the bytes installed. The values are the install records' (the runtime's and the player's own
 * manifests, verified when `webnubs:runtime` and `webnubs:player` placed the files), so each is
 * compared here with a hash of the bytes the fixture sets hold. Widget modules are not among them:
 * the viewer verifies those itself before they run. The package's RuntimeImportMapTest and
 * PlayerPageTest pin the mechanism; these pin that this host's pages carry it.
 */
class IntegrityTest extends TestCase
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
    public function the_page_map_carries_integrity_for_every_import_but_the_boot_script(): void
    {
        config(['webnubs.delivery.isolation' => 'inline']);
        $map = $this->map($this->get(self::ORIGIN.'/content/photosynthesis-demo')->assertOk()->getContent());

        $this->assertMapIntegrity($map);
    }

    #[Test]
    public function the_boot_script_carries_its_integrity(): void
    {
        config(['webnubs.delivery.isolation' => 'inline']);
        $html = $this->get(self::ORIGIN.'/content/photosynthesis-demo')->assertOk()->getContent();

        $this->assertSame(1, preg_match('#<script type="module" nonce="[^"]+" src="([^"]+/boot\.js)" integrity="([^"]+)"></script>#', $html, $boot));
        $this->assertSame(self::sri($this->fileFor($boot[1])), $boot[2]);
    }

    #[Test]
    public function the_frame_document_map_and_script_carry_integrity(): void
    {
        config(['webnubs.delivery.isolation' => 'frame']);
        $html = $this->get(self::ORIGIN.'/grout/frame/photosynthesis-demo')->assertOk()->getContent();
        $map = $this->map($html);

        $this->assertArrayHasKey('@webnubs/player/port-adapter', $map['imports']);
        $this->assertMapIntegrity($map);
        $this->assertSame(1, preg_match('#src="([^"]+/frame-boot\.js)" integrity="([^"]+)"#', $html, $boot));
        $this->assertSame(self::sri($this->fileFor($boot[1])), $boot[2]);
    }

    #[Test]
    public function the_outer_page_in_frame_mode_maps_only_the_players_entries_with_integrity(): void
    {
        config(['webnubs.delivery.isolation' => 'frame']);
        $html = $this->get(self::ORIGIN.'/content/photosynthesis-demo')->assertOk()->getContent();
        $map = $this->map($html);

        $this->assertSame(['@webnubs/player/adapter', '@webnubs/player/port-adapter', '@webnubs/player/embed'], array_keys($map['imports']));
        $this->assertMapIntegrity($map);
        $this->assertSame(1, preg_match('#src="([^"]+/boot\.js)" integrity="([^"]+)"#', $html, $boot));
        $this->assertSame(self::sri($this->fileFor($boot[1])), $boot[2]);
    }

    #[Test]
    public function each_page_reports_a_boot_script_that_fails_to_load(): void
    {
        $pages = [
            ['inline', '/content/photosynthesis-demo', 'boot.js'],
            ['frame', '/grout/frame/photosynthesis-demo', 'frame-boot.js'],
            ['frame', '/content/photosynthesis-demo', 'boot.js'],
        ];
        foreach ($pages as [$mode, $path, $file]) {
            config(['webnubs.delivery.isolation' => $mode]);
            $html = $this->get(self::ORIGIN.$path)->assertOk()->getContent();
            preg_match_all('/<script nonce="[^"]+">(.*?)<\/script>/s', $html, $inline);
            $this->assertCount(1, $inline[1], "{$path} ({$mode}): one reporter");
            $this->assertStringContainsString('\/grout\/player\/', $inline[1][0]);
            $this->assertStringContainsString("{$file}\"", $inline[1][0]);
            $this->assertStringContainsString("boot failed: {$file} did not load", $inline[1][0]);
            $this->assertStringContainsString("addEventListener('error'", $inline[1][0]);
        }
    }

    /** @param array{imports: array<string, string>, integrity?: array<string, string>} $map */
    private function assertMapIntegrity(array $map): void
    {
        $this->assertArrayHasKey('integrity', $map, 'the map carries no integrity block');
        $this->assertSame([], array_values(array_diff(array_values($map['imports']), array_keys($map['integrity']))), 'a mapped module has no integrity');

        foreach ($map['integrity'] as $url => $value) {
            $this->assertSame(self::sri($this->fileFor($url)), $value, "wrong integrity for {$url}");
        }
    }

    /** The fixture file a mapped URL (`/grout/<runtime|player>/<build>/<file>`) was installed from. */
    private function fileFor(string $url): string
    {
        $this->assertSame(1, preg_match('#/grout/(runtime|player)/[0-9a-f]{16}/([^/]+)$#', parse_url(html_entity_decode($url), PHP_URL_PATH), $m), "unexpected URL {$url}");

        return ($m[1] === 'runtime' ? PrebuiltFixtures::runtimeDir() : PrebuiltFixtures::playerDir()).'/'.$m[2];
    }

    private static function sri(string $file): string
    {
        return 'sha384-'.base64_encode(hash_file('sha384', $file, true));
    }

    /** @return array<string, mixed> */
    private function map(string $html): array
    {
        $this->assertSame(1, preg_match('/<script type="importmap" nonce="[^"]+">(.*?)<\/script>/s', $html, $m), 'no import map');

        return json_decode($m[1], true, flags: JSON_THROW_ON_ERROR);
    }
}
