<?php

namespace Tests\Delivery\Page;

use PHPUnit\Framework\Attributes\Test;
use WebNubs\Laravel\Delivery\Prebuilt\Models\PrebuiltSetRecord;
use Tests\PackageTestCase;
use WebNubs\Laravel\Delivery\Page\PlayerNotInstalled;
use WebNubs\Laravel\Delivery\Page\RuntimeImportMap;
use WebNubs\Laravel\Delivery\Page\RuntimeNotInstalled;
use WebNubs\Laravel\Delivery\Prebuilt\PrebuiltSet;
use WebNubs\Laravel\Delivery\Prebuilt\SetKind;

/** The map a page carries, from the active sets' manifests. Ported from ImmutableAssetsTest's map parts and IntegrityTest. */
final class RuntimeImportMapTest extends PackageTestCase
{
    use PreparesPages;

    protected function tearDown(): void
    {
        $this->tearDownDistributionRoots();
        parent::tearDown();
    }

    private function map(): RuntimeImportMap
    {
        return $this->app->make(RuntimeImportMap::class);
    }

    private function manifest(SetKind $kind): array
    {
        $record = PrebuiltSetRecord::where('kind', $kind->value)->where('active', true)->firstOrFail();

        return $record->manifest;
    }

    #[Test]
    public function the_page_map_holds_the_runtime_the_viewer_and_the_players_entries_at_pinned_urls(): void
    {
        $this->preparePages();
        $runtime = $this->manifest(SetKind::Runtime);
        $player = $this->manifest(SetKind::Player);

        $map = $this->map()->forPage();

        $this->assertSame([
            'lit' => self::ASSETS."/runtime/{$runtime['build']}/lit.js",
            '@webnubs/widget-base' => self::ASSETS."/runtime/{$runtime['build']}/base.js",
            '@webnubs/viewer' => self::ASSETS."/runtime/{$runtime['build']}/viewer.js",
            '@webnubs/player/adapter' => self::ASSETS."/player/{$player['build']}/adapter.js",
            '@webnubs/player/port-adapter' => self::ASSETS."/player/{$player['build']}/port-adapter.js",
            '@webnubs/player/embed' => self::ASSETS."/player/{$player['build']}/grout-embed.js",
        ], $map['imports']);
    }

    #[Test]
    public function the_map_never_uses_scopes(): void
    {
        $this->preparePages();

        foreach ([$this->map()->forPage(), $this->map()->forFrame(), $this->map()->forFramedOuterPage()] as $map) {
            $this->assertSame(['imports', 'integrity'], array_keys($map));
        }
    }

    #[Test]
    public function integrity_covers_every_runtime_module_file_chunks_included_and_matches_the_bytes(): void
    {
        $this->preparePages();
        $runtime = $this->manifest(SetKind::Runtime);

        $integrity = $this->map()->forPage()['integrity'];

        foreach (['viewer.js', 'shared.js', 'lit.js', 'base.js'] as $file) {
            $url = self::ASSETS."/runtime/{$runtime['build']}/{$file}";
            $bytes = file_get_contents("{$this->publicRoot}/grout/runtime/{$runtime['build']}/{$file}");
            $this->assertSame('sha384-'.base64_encode(hash('sha384', $bytes, true)), $integrity[$url], $file);
        }
    }

    #[Test]
    public function integrity_leaves_out_the_optional_sets_files_and_grout_embed(): void
    {
        $this->setUpSets();
        config(['webnubs.delivery.assets_url' => self::ASSETS]);
        $dir = $this->writeSet(SetKind::Runtime, [
            'viewer.js' => 'v', 'lit.js' => 'l', 'chunk.js' => 'c', 'katex.js' => 'k', 'grout-embed.js' => 'e',
        ], [
            'imports' => ['lit' => 'lit.js'], 'viewer' => 'viewer.js', 'substrates' => [],
            'optional' => ['maths' => ['imports' => ['katex' => 'katex.js']]],
        ]);
        app(PrebuiltSet::class)->installFolder(SetKind::Runtime, $dir);
        app(PrebuiltSet::class)->installFolder(SetKind::Player, $this->playerSet(externals: ['@webnubs/viewer']));
        $build = $this->manifest(SetKind::Runtime)['build'];

        $keys = array_keys($this->map()->forPage()['integrity']);

        foreach (['viewer.js', 'lit.js', 'chunk.js'] as $file) {
            $this->assertContains(self::ASSETS."/runtime/{$build}/{$file}", $keys, $file);
        }
        foreach (['katex.js', 'grout-embed.js'] as $file) {
            $this->assertNotContains(self::ASSETS."/runtime/{$build}/{$file}", $keys, $file);
        }
    }

    #[Test]
    public function the_players_mapped_files_get_integrity_and_its_boot_files_do_not_need_one(): void
    {
        $this->preparePages();
        $player = $this->manifest(SetKind::Player);

        $integrity = $this->map()->forPage()['integrity'];

        foreach (['adapter.js', 'port-adapter.js', 'grout-embed.js'] as $file) {
            $this->assertSame($player['files'][$file], $integrity[self::ASSETS."/player/{$player['build']}/{$file}"], $file);
        }
    }

    #[Test]
    public function the_frame_map_is_the_pages_map(): void
    {
        $this->preparePages();

        $this->assertSame($this->map()->forPage(), $this->map()->forFrame());
    }

    #[Test]
    public function the_framed_outer_page_maps_the_players_entries_only(): void
    {
        $this->preparePages();
        $player = $this->manifest(SetKind::Player);

        $map = $this->map()->forFramedOuterPage();

        $this->assertSame(['@webnubs/player/adapter', '@webnubs/player/port-adapter', '@webnubs/player/embed'], array_keys($map['imports']));
        foreach (array_keys($map['integrity']) as $url) {
            $this->assertStringStartsWith(self::ASSETS."/player/{$player['build']}/", $url);
        }
    }

    #[Test]
    public function the_framed_outer_page_needs_no_runtime(): void
    {
        $this->preparePages(runtime: false);

        $this->assertArrayHasKey('@webnubs/player/embed', $this->map()->forFramedOuterPage()['imports']);
    }

    #[Test]
    public function a_cdn_base_names_every_url(): void
    {
        $this->preparePages();
        config(['webnubs.delivery.assets_url' => 'https://cdn.example/grout']);

        $map = $this->map()->forPage();

        foreach ([...$map['imports'], ...array_keys($map['integrity'])] as $url) {
            $this->assertStringStartsWith('https://cdn.example/grout/', $url);
        }
    }

    #[Test]
    public function the_substrates_are_the_active_runtimes(): void
    {
        $this->setUpSets();
        $substrates = [['specifier' => 'lit', 'range' => '3.3.3', 'lowest' => '3.3.3', 'highest' => '3.3.3']];
        $dir = $this->writeSet(SetKind::Runtime, ['viewer.js' => 'v', 'lit.js' => 'l'], [
            'imports' => ['lit' => 'lit.js'], 'viewer' => 'viewer.js', 'substrates' => $substrates, 'optional' => [],
        ]);
        app(PrebuiltSet::class)->installFolder(SetKind::Runtime, $dir);

        $this->assertSame($substrates, $this->map()->substrates());
    }

    #[Test]
    public function no_runtime_names_webnubs_runtime(): void
    {
        $this->preparePages(runtime: false);

        $this->expectException(RuntimeNotInstalled::class);
        $this->expectExceptionMessage('webnubs:runtime');
        $this->map()->forPage();
    }

    #[Test]
    public function no_runtime_has_no_substrates_to_claim(): void
    {
        $this->preparePages(runtime: false);

        $this->expectException(RuntimeNotInstalled::class);
        $this->map()->substrates();
    }

    #[Test]
    public function a_page_without_a_player_maps_the_runtime_alone(): void
    {
        $this->preparePages(player: false);

        $map = $this->map()->forPage();

        $this->assertArrayHasKey('@webnubs/viewer', $map['imports']);
        $this->assertArrayNotHasKey('@webnubs/player/embed', $map['imports']);
        foreach (array_keys($map['integrity']) as $url) {
            $this->assertStringNotContainsString('/player/', $url);
        }
    }

    #[Test]
    public function a_page_with_a_player_still_maps_the_players_entries(): void
    {
        $this->preparePages();

        $this->assertArrayHasKey('@webnubs/player/embed', $this->map()->forPage()['imports']);
    }

    #[Test]
    public function the_frame_and_the_framed_outer_page_still_need_the_player(): void
    {
        $this->preparePages(player: false);

        foreach (['forFrame', 'forFramedOuterPage'] as $method) {
            try {
                $this->map()->$method();
                $this->fail("{$method} should refuse");
            } catch (PlayerNotInstalled $e) {
                $this->assertStringContainsString('webnubs:player', $e->getMessage());
            }
        }
    }

    #[Test]
    public function the_map_describes_one_build_even_if_another_activates_mid_render(): void
    {
        $this->preparePages();
        $map = $this->map();
        $first = $map->forPage();

        // Another process activates a build: a row flip, which does not touch this request's cache.
        PrebuiltSetRecord::where('kind', 'runtime')->update(['active' => false]);
        PrebuiltSetRecord::create(['kind' => 'runtime', 'build' => 'ffffffffffffffff', 'disk' => 'wn', 'path' => 'grout/runtime/ffffffffffffffff', 'manifest' => [], 'active' => true]);

        $this->assertSame($first, $map->forPage());
    }
}
