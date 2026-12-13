<?php

namespace Tests\Feature\Grout;

use App\Grout\Viewer\HostAsset;
use App\Grout\Viewer\ImportMap;
use Database\Seeders\DemoContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * INTEGRITY-004: every module grout-host serves at a URL the browser loads carries SHA-384
 * integrity of the bytes it serves. Widget modules are not among them: the viewer verifies those
 * itself before they run.
 */
class IntegrityTest extends TestCase
{
    use RefreshDatabase;

    private const INTEGRITY = 'sha256-ebfec892542704dd1f8683d2334f518ff2d491dec7f5d614e2bc643e19b7d6b9';

    private const ORIGIN = 'https://grout-host.test';

    /** @var array<string, string> mapped URL suffix => file on disk */
    private array $runtimeFiles = [];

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

        // Real bytes in the fake runtime build, each distinct, so a hash of the wrong file fails.
        $dir = "{$this->runtimeRoot}/public/runtime/".self::RUNTIME_BUILD;
        $files = [...array_keys(self::runtimeManifest()['files']), 'grout-embed.js'];
        foreach ($files as $file) {
            file_put_contents("{$dir}/{$file}", "export const name = '{$file}';\n");
            $this->runtimeFiles['/runtime/'.self::RUNTIME_BUILD."/{$file}"] = "{$dir}/{$file}";
        }
    }

    #[Test]
    public function the_page_map_carries_integrity_for_every_import(): void
    {
        config(['grout.isolation' => 'inline']);
        $map = $this->map($this->get(self::ORIGIN.'/content/photosynthesis-demo')->assertOk()->getContent());

        $this->assertMapIntegrity($map);
    }

    #[Test]
    public function the_boot_script_carries_its_integrity(): void
    {
        config(['grout.isolation' => 'inline']);
        $html = $this->get(self::ORIGIN.'/content/photosynthesis-demo')->assertOk()->getContent();
        $assets = app(HostAsset::class);

        $this->assertStringContainsString(
            '<script type="module" src="'.$assets->url('boot.js').'" integrity="'.self::sri(public_path('grout/boot.js')).'"></script>',
            $html,
        );
    }

    #[Test]
    public function the_frame_document_map_and_script_carry_integrity(): void
    {
        config(['grout.isolation' => 'frame']);
        $html = $this->get(self::ORIGIN.'/content/photosynthesis-demo/frame')->assertOk()->getContent();
        $map = $this->map($html);

        $this->assertArrayHasKey('grout-host/port-adapter', $map['imports']);
        $this->assertMapIntegrity($map);
        $this->assertStringContainsString(
            'src="'.app(HostAsset::class)->url('frame-boot.js').'" integrity="'.self::sri(public_path('grout/frame-boot.js')).'"',
            $html,
        );
    }

    #[Test]
    public function every_file_of_the_build_is_keyed_including_the_shared_chunks_mapped_modules_import(): void
    {
        config(['grout.isolation' => 'inline']);
        $dir = "{$this->runtimeRoot}/public/runtime/".self::RUNTIME_BUILD;
        file_put_contents("{$dir}/shared-reactive-element.js", "export const shared = 1;\n");

        $map = $this->map($this->get(self::ORIGIN.'/content/photosynthesis-demo')->assertOk()->getContent());
        $chunk = array_find_key($map['integrity'], fn ($v, $url) => str_ends_with($url, '/shared-reactive-element.js'));

        $this->assertNotNull($chunk, 'a shared chunk a mapped module imports is not keyed');
        $this->assertSame(self::sri("{$dir}/shared-reactive-element.js"), $map['integrity'][$chunk]);
    }

    #[Test]
    public function one_render_takes_its_urls_and_its_hashes_from_one_build(): void
    {
        $map = app(ImportMap::class);
        $url = $map->runtimeAsset('grout-embed.js');

        // grout:runtime activates another build mid-render.
        $other = 'feedfacecafe0002';
        @mkdir("{$this->runtimeRoot}/public/runtime/{$other}");
        file_put_contents("{$this->runtimeRoot}/public/runtime/{$other}/grout-embed.js", "export const other = 2;\n");
        file_put_contents("{$this->runtimeRoot}/storage/runtime.json", json_encode(['build' => $other]));

        $this->assertStringContainsString('/'.self::RUNTIME_BUILD.'/', $url);
        $this->assertSame(self::sri("{$this->runtimeRoot}/public/runtime/".self::RUNTIME_BUILD.'/grout-embed.js'), $map->runtimeAssetIntegrity('grout-embed.js'));
    }

    #[Test]
    public function the_outer_page_maps_grout_embed_with_integrity(): void
    {
        config(['grout.isolation' => 'frame']);
        $html = $this->get(self::ORIGIN.'/content/photosynthesis-demo')->assertOk()->getContent();
        $map = $this->map($html);

        $this->assertSame(['grout-embed'], array_keys($map['imports']));
        $this->assertStringEndsWith('/runtime/'.self::RUNTIME_BUILD.'/grout-embed.js', $map['imports']['grout-embed']);
        $this->assertMapIntegrity($map);
        $this->assertStringContainsString(
            'src="'.app(HostAsset::class)->url('embed-page.js').'" integrity="'.self::sri(public_path('grout/embed-page.js')).'"',
            $html,
        );
    }

    #[Test]
    public function each_page_reports_a_boot_script_that_fails_to_load(): void
    {
        $assets = app(HostAsset::class);
        $pages = [
            ['inline', '/content/photosynthesis-demo', 'boot.js'],
            ['frame', '/content/photosynthesis-demo/frame', 'frame-boot.js'],
            ['frame', '/content/photosynthesis-demo', 'embed-page.js'],
        ];
        foreach ($pages as [$mode, $path, $file]) {
            config(['grout.isolation' => $mode]);
            $html = $this->get(self::ORIGIN.$path)->assertOk()->getContent();
            preg_match_all('/<script nonce="[^"]+">(.*?)<\/script>/s', $html, $inline);
            $this->assertCount(1, $inline[1], "{$path} ({$mode}): one reporter");
            $this->assertStringContainsString(json_encode($assets->url($file)), $inline[1][0], "{$path} ({$mode})");
            $this->assertStringContainsString("boot failed: {$file} did not load", $inline[1][0]);
            $this->assertStringContainsString("addEventListener('error'", $inline[1][0]);
        }
    }

    #[Test]
    public function a_runtime_file_missing_from_the_build_gets_no_entry_and_never_fails_the_page(): void
    {
        config(['grout.isolation' => 'inline']);
        $before = $this->map($this->get(self::ORIGIN.'/content/photosynthesis-demo')->assertOk()->getContent());
        $missing = array_find_key($this->runtimeFiles, fn ($file, $suffix) => str_ends_with($suffix, '/lit.js'));
        unlink($this->runtimeFiles[$missing]);
        // A second request in one test shares the container: drop the first one's file hashes.
        $this->app->forgetScopedInstances();

        $map = $this->map($this->get(self::ORIGIN.'/content/photosynthesis-demo')->assertOk()->getContent());

        $this->assertStringEndsWith($missing, $map['imports']['lit']);
        $this->assertArrayNotHasKey($map['imports']['lit'], $map['integrity']);
        // The shared chunks keep theirs: only the missing file's entry is gone.
        $this->assertSame(array_keys(array_diff_key($before['integrity'], [$map['imports']['lit'] => true])), array_keys($map['integrity']));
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

    /** The file a mapped URL is served from: the fake runtime build, or the app's public grout/ root. */
    private function fileFor(string $url): string
    {
        $path = parse_url($url, PHP_URL_PATH);
        foreach ($this->runtimeFiles as $suffix => $file) {
            if (str_ends_with($path, $suffix)) {
                return $file;
            }
        }

        return public_path(ltrim($path, '/'));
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
