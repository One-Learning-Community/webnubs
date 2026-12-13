<?php

namespace Tests\Feature\Grout;

use App\Models\ContentInstance;
use Database\Seeders\DemoContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;
use WebNubs\Laravel\Delivery\Prebuilt\ActiveSets;
use WebNubs\Laravel\Delivery\Prebuilt\Models\PrebuiltSetRecord;
use WebNubs\Laravel\Delivery\Prebuilt\SetKind;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;

class ContentPageTest extends TestCase
{
    use RefreshDatabase;

    private const INTEGRITY = 'sha256-ebfec892542704dd1f8683d2334f518ff2d491dec7f5d614e2bc643e19b7d6b9';

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(DemoContentSeeder::class);
    }

    #[Test]
    public function the_import_map_carries_the_nonce_the_csp_names(): void
    {
        $this->install();

        $response = $this->get('/content/photosynthesis-demo')->assertOk();

        preg_match("/'nonce-([^']+)'/", $response->headers->get('Content-Security-Policy'), $csp);
        preg_match('/<script type="importmap" nonce="([^"]+)">/', $response->getContent(), $page);

        $this->assertNotEmpty($csp[1] ?? null, 'CSP names no nonce');
        $this->assertSame($csp[1], $page[1] ?? null, 'import map nonce does not match the CSP');
        $this->assertStringContainsString('blob:', $response->headers->get('Content-Security-Policy'));
        $this->assertStringNotContainsString('unsafe-inline', explode(';', $response->headers->get('Content-Security-Policy'))[1]);
    }

    #[Test]
    public function the_viewer_region_sits_inside_the_pages_one_main_landmark(): void
    {
        $this->install();

        $html = $this->get('/content/photosynthesis-demo')->assertOk()->getContent();

        $this->assertSame(1, substr_count($html, '<main>'));
        $this->assertMatchesRegularExpression('#<main>.*<h1>.*<div data-grout-viewer></div>.*</main>#s', $html);
    }

    #[Test]
    public function the_import_map_maps_every_runtime_specifier(): void
    {
        $this->install();

        $map = $this->jsonFromScript($this->get('/content/photosynthesis-demo')->getContent(), 'type="importmap" nonce="[^"]+"');

        $this->assertEqualsCanonicalizing(
            [
                ...array_keys(self::runtimeManifest()['imports']),
                '@webnubs/viewer',
                '@webnubs/player/adapter',
                '@webnubs/player/port-adapter',
                '@webnubs/player/embed',
            ],
            array_keys($map['imports']),
        );
        $this->assertArrayNotHasKey('scopes', $map);
    }

    #[Test]
    public function the_runtime_maps_every_widget_base_export(): void
    {
        $manifest = json_decode(
            (string) file_get_contents(config('grout.workspace').'/packages/widget-base/package.json'),
            true,
            flags: JSON_THROW_ON_ERROR,
        );
        $subpaths = array_values(array_filter(
            array_keys($manifest['exports'] ?? []),
            fn (string $key): bool => $key !== './package.json',
        ));

        // Anti-vacuity: `.`, `./lit`, `./state`, `./keys-single` and `./text` at least.
        $this->assertGreaterThanOrEqual(5, count($subpaths));

        foreach ($subpaths as $subpath) {
            $specifier = $subpath === '.' ? '@webnubs/widget-base' : '@webnubs/widget-base/'.substr($subpath, 2);
            $this->assertArrayHasKey(
                $specifier,
                self::runtimeManifest()['imports'],
                "runtime.json does not map {$specifier}, which @webnubs/widget-base exports",
            );
        }
    }

    #[Test]
    public function runtime_specifiers_resolve_into_the_active_build_directory(): void
    {
        $this->install();

        $map = $this->jsonFromScript($this->get('/content/photosynthesis-demo')->getContent(), 'type="importmap" nonce="[^"]+"');

        $build = app(ActiveSets::class)->manifest(SetKind::Runtime)->build;
        foreach (self::runtimeManifest()['imports'] as $specifier => $file) {
            $this->assertSame(url("grout/runtime/{$build}/{$file}"), $map['imports'][$specifier]);
        }
        $this->assertSame(url("grout/runtime/{$build}/viewer.js"), $map['imports']['@webnubs/viewer']);
    }

    #[Test]
    public function the_boot_script_and_the_players_entries_are_pinned_to_the_active_player_build(): void
    {
        $this->install();

        $html = $this->get('/content/photosynthesis-demo')->getContent();
        $map = $this->jsonFromScript($html, 'type="importmap" nonce="[^"]+"');
        preg_match('/<script type="module" nonce="[^"]+" src="([^"]+)" integrity="([^"]+)"><\/script>/', $html, $boot);

        $player = app(ActiveSets::class)->manifest(SetKind::Player);
        $this->assertSame(url("grout/player/{$player->build}/boot.js"), html_entity_decode($boot[1] ?? ''));
        $this->assertSame($player->files['boot.js'], $boot[2] ?? null);
        $this->assertSame(url("grout/player/{$player->build}/adapter.js"), $map['imports']['@webnubs/player/adapter']);
        $this->assertSame($player->files['adapter.js'], $map['integrity'][$map['imports']['@webnubs/player/adapter']]);
    }

    #[Test]
    public function every_script_url_on_the_page_is_immutable_or_digest_versioned(): void
    {
        $this->install();

        $html = $this->get('/content/photosynthesis-demo')->getContent();
        $map = $this->jsonFromScript($html, 'type="importmap" nonce="[^"]+"');
        $boot = $this->jsonFromScript($html, 'type="application\/json" data-grout-data');
        preg_match_all('/<script[^>]*\ssrc="([^"]+)"/', $html, $srcs);

        $urls = [
            ...array_values($map['imports']),
            ...array_map('html_entity_decode', $srcs[1]),
            ...array_map(
                fn (array $w) => $boot['origins']['primary'].substr($w['module']['path'], 2),
                $boot['content']['widgets'],
            ),
        ];

        $this->assertNotEmpty($srcs[1]);
        foreach ($urls as $url) {
            $this->assertMatchesRegularExpression('#/grout/(runtime|player|widgets)/[0-9a-f]{16}/#', $url);
        }
        $this->assertStringNotContainsString('/grout/vendor/', $html);
        $this->assertStringNotContainsString('\/grout\/vendor\/', $html);
    }

    #[Test]
    public function a_host_whose_runtime_is_not_installed_answers_503_with_no_import_map(): void
    {
        $this->install();
        PrebuiltSetRecord::where('kind', SetKind::Runtime->value)->delete();

        $this->get('/content/photosynthesis-demo')
            ->assertStatus(503)
            ->assertSee('webnubs:runtime')
            ->assertDontSee('type="importmap"', escape: false);
    }

    #[Test]
    public function a_host_whose_player_is_not_installed_answers_503_naming_the_command(): void
    {
        $this->install();
        PrebuiltSetRecord::where('kind', SetKind::Player->value)->delete();

        $this->get('/content/photosynthesis-demo')
            ->assertStatus(503)
            ->assertSee('webnubs:player')
            ->assertDontSee('type="importmap"', escape: false);
    }

    #[Test]
    public function the_viewer_receives_the_installed_digest_for_each_widget(): void
    {
        $this->install();

        $boot = $this->jsonFromScript($this->get('/content/photosynthesis-demo')->getContent(), 'type="application\/json" data-grout-data');

        $this->assertSame(['title' => 'Multiple choice question'], $boot['manifest'][self::INTEGRITY]);
        $this->assertSame('inline', $boot['mode']);
        $this->assertSame(
            ['origin' => 'primary', 'path' => './widgets/ebfec892542704dd/webnubs-widget-mcq.js', 'integrity' => self::INTEGRITY],
            $boot['content']['widgets'][0]['module'],
        );
        $this->assertSame('photosynthesis-demo', $boot['content']['contentInstanceId']);
    }

    #[Test]
    public function author_content_cannot_close_the_script_element(): void
    {
        $this->install();
        $content = ContentInstance::first();
        $widgets = $content->widgets;
        $widgets[0]['config']->stem = '</script><script>alert(1)</script>';
        $content->update(['widgets' => $widgets]);

        $this->get('/content/photosynthesis-demo')
            ->assertOk()
            ->assertDontSee('</script><script>alert(1)', escape: false);
    }

    #[Test]
    public function content_naming_an_uninstalled_module_is_refused_in_its_own_placement(): void
    {
        $html = $this->get('/content/photosynthesis-demo')->assertOk()->assertSee('webnubs:install')->getContent();

        $this->assertStringNotContainsString('data-grout-data', $html);
        $this->assertStringContainsString('data-grout-status data-ok="false"', $html);
    }

    /** @return list<array{string|null}> */
    public static function underivableServedPaths(): array
    {
        return [
            'null' => [null],
            'traversal' => ['widgets/../x.js'],
            'uppercase hex' => ['widgets/ABCDEF0123456789/webnubs-widget-mcq.js'],
            'other basename' => ['widgets/ebfec892542704dd/other.js'],
            'other directory' => ['elsewhere/ebfec892542704dd/webnubs-widget-mcq.js'],
            'no digest directory' => ['widgets/webnubs-widget-mcq.js'],
        ];
    }

    #[Test]
    #[DataProvider('underivableServedPaths')]
    public function a_served_path_not_derived_from_the_logical_path_is_never_emitted(?string $servedPath): void
    {
        $this->install($servedPath);

        $html = $this->get('/content/photosynthesis-demo')->assertOk()->assertSee('webnubs:install')->getContent();

        $this->assertStringNotContainsString('data-grout-data', $html);
    }

    #[Test]
    public function the_viewer_receives_each_modules_declared_tokens_and_each_entrys_values(): void
    {
        // MODULE-032 and ENVELOPE-036: the declarations travel with the install record, the
        // author's values with the entry, both unchanged; the viewer decides what applies.
        $this->install();
        $declared = [['name' => '--wn-accent', 'syntax' => '<color>', 'default' => '#154a9e']];
        InstalledModule::query()->update(['tokens' => json_encode($declared)]);
        $instance = ContentInstance::where('public_id', 'photosynthesis-demo')->firstOrFail();
        $widgets = $instance->widgets;
        $widgets[0]['tokens'] = ['--wn-accent' => '#aa0000'];
        $instance->widgets = $widgets;
        $instance->save();

        $boot = $this->jsonFromScript($this->get('/content/photosynthesis-demo')->getContent(), 'type="application\/json" data-grout-data');

        $this->assertSame(
            ['title' => 'Multiple choice question', 'tokens' => $declared],
            $boot['manifest'][self::INTEGRITY],
        );
        $this->assertSame(['--wn-accent' => '#aa0000'], $boot['content']['widgets'][0]['tokens']);
    }

    private function install(string|false|null $servedPath = false): void
    {
        InstalledModule::create([
            'path' => 'widgets/webnubs-widget-mcq.js',
            'name' => 'test-'.basename('widgets/webnubs-widget-mcq.js', '.js'),
            'disk' => 'public',
            'externals' => [],
            'served_path' => $servedPath === false
                ? Installer::servedPath('widgets/webnubs-widget-mcq.js', Integrity::parse(self::INTEGRITY)->digest)
                : $servedPath,
            'integrity' => self::INTEGRITY,
            'title' => 'Multiple choice question',
        ]);
    }

    /** @return array<mixed> */
    private function jsonFromScript(string $html, string $attributes): array
    {
        preg_match("/<script {$attributes}>(.*?)<\/script>/s", $html, $m);

        return json_decode($m[1] ?? 'null', true, flags: JSON_THROW_ON_ERROR);
    }
}
