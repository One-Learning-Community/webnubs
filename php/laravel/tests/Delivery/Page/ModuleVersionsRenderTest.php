<?php

namespace Tests\Delivery\Page;

use Illuminate\Support\Collection;
use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Delivery\Content\PublishedContent;
use WebNubs\Laravel\Delivery\Page\ConfigVersionMismatch;
use WebNubs\Laravel\Delivery\Page\HostThemes;
use WebNubs\Laravel\Delivery\Page\ModuleNotInstalled;
use WebNubs\Laravel\Delivery\Page\ViewerInputs;
use WebNubs\Laravel\Registry\Installer;

/** Stored content names a module by its hash; render finds that exact version. */
final class ModuleVersionsRenderTest extends PackageTestCase
{
    use PreparesPages;

    protected function setUp(): void
    {
        parent::setUp();
        $this->preparePages(runtime: false, player: false);
    }

    protected function tearDown(): void
    {
        $this->tearDownDistributionRoots();
        parent::tearDown();
    }

    private function inputs(string ...$entries): array
    {
        $content = new PublishedContent('c', json_decode(self::envelope('['.implode(',', $entries).']'), false, flags: JSON_THROW_ON_ERROR));

        return $this->app->make(ViewerInputs::class)->forContent($content);
    }

    #[Test]
    public function an_entry_pinned_by_hash_renders_after_the_module_moved_to_another_path(): void
    {
        $before = $this->installModule('widgets/mcq.js');
        $entry = self::pinnedEntry($before);
        // The same widget (same name, same bytes) reinstalled under a new logical path.
        $before->update([
            'path' => 'widgets/quiz.js',
            'served_path' => Installer::servedPath('widgets/quiz.js', hash('sha256', 'bytes of widgets/mcq.js')),
        ]);

        $widget = $this->inputs($entry)['content']['widgets'][0];

        $this->assertSame((string) $before->integrity, $widget['module']['integrity']);
        $this->assertSame('./'.$before->served_path, $widget['module']['path']);
        $this->assertStringContainsString('quiz.js', $widget['module']['path']);
    }

    #[Test]
    public function old_content_keeps_the_old_bytes_after_an_update(): void
    {
        $old = $this->installModule('widgets/mcq.js', bytes: 'one', current: false);
        $new = $this->installModule('widgets/mcq.js', bytes: 'two');

        $widgets = $this->inputs(self::pinnedEntry($old, 'a'), self::pinnedEntry($new, 'b'))['content']['widgets'];

        $this->assertSame('./'.$old->served_path, $widgets[0]['module']['path']);
        $this->assertSame('./'.$new->served_path, $widgets[1]['module']['path']);
        $this->assertNotSame($widgets[0]['module']['integrity'], $widgets[1]['module']['integrity']);
    }

    #[Test]
    public function both_versions_appear_in_the_viewer_manifest_when_a_page_uses_both(): void
    {
        $old = $this->installModule('widgets/mcq.js', bytes: 'one', current: false);
        $new = $this->installModule('widgets/mcq.js', bytes: 'two');

        $manifest = $this->inputs(self::pinnedEntry($old, 'a'), self::pinnedEntry($new, 'b'))['manifest'];

        $this->assertEqualsCanonicalizing([(string) $old->integrity, (string) $new->integrity], array_keys($manifest));
    }

    #[Test]
    public function the_manifest_still_lists_every_current_module_and_not_superseded_versions_nothing_pins(): void
    {
        $unused = $this->installModule('widgets/other.js');
        $this->installModule('widgets/mcq.js', bytes: 'one', current: false);
        $new = $this->installModule('widgets/mcq.js', bytes: 'two');

        $manifest = $this->inputs(self::pinnedEntry($new))['manifest'];

        $this->assertEqualsCanonicalizing([(string) $unused->integrity, (string) $new->integrity], array_keys($manifest));
    }

    #[Test]
    public function a_legacy_string_resolves_to_the_current_version(): void
    {
        $this->installModule('widgets/mcq.js', bytes: 'one', current: false);
        $new = $this->installModule('widgets/mcq.js', bytes: 'two');

        $widget = $this->inputs(self::entry())['content']['widgets'][0];

        $this->assertSame((string) $new->integrity, $widget['module']['integrity']);
    }

    #[Test]
    public function the_url_in_an_entry_is_not_used_to_find_the_module(): void
    {
        $module = $this->installModule('widgets/mcq.js');
        $mirrored = self::pinnedEntry($module, url: 'https://mirror.example/elsewhere/mcq.js');

        $widget = $this->inputs($mirrored)['content']['widgets'][0];

        $this->assertSame('./'.$module->served_path, $widget['module']['path'], 'served from the host\'s own configured origin');
    }

    #[Test]
    public function the_hex_spelling_of_a_digest_finds_the_same_module(): void
    {
        $module = $this->installModule('widgets/mcq.js');
        $hex = (string) $module->integrity;

        $widget = $this->inputs(self::pinnedEntry($module, integrity: $hex))['content']['widgets'][0];

        $this->assertSame($hex, $widget['module']['integrity']);
    }

    #[Test]
    public function an_unknown_hash_is_refused_and_names_the_hash(): void
    {
        $module = $this->installModule('widgets/mcq.js');
        $other = 'sha256-'.hash('sha256', 'something else');

        try {
            $this->inputs(self::pinnedEntry($module, integrity: $other));
            $this->fail('expected ModuleNotInstalled');
        } catch (ModuleNotInstalled $e) {
            $this->assertStringContainsString($other, $e->getMessage());
            $this->assertStringContainsString('"w"', $e->getMessage());
        }
    }

    #[Test]
    public function an_unknown_hash_for_a_file_that_is_installed_at_another_version_says_so(): void
    {
        $module = $this->installModule('widgets/mcq.js');
        $other = 'sha256-'.hash('sha256', 'something else');

        try {
            $this->inputs(self::pinnedEntry($module, integrity: $other));
            $this->fail('expected ModuleNotInstalled');
        } catch (ModuleNotInstalled $e) {
            $this->assertStringContainsString('different version of widgets/mcq.js', $e->getMessage());
        }
    }

    #[Test]
    public function a_malformed_module_is_refused(): void
    {
        $this->installModule('widgets/mcq.js');
        $broken = '{"widgetId":"w","module":{"url":"https://x.example/a.js"},"configVersion":1,"config":{}}';

        $this->expectException(ModuleNotInstalled::class);
        $this->expectExceptionMessage('not a module reference');
        $this->inputs($broken);
    }

    #[Test]
    public function the_config_version_is_compared_against_the_pinned_row(): void
    {
        $old = $this->installModule('widgets/mcq.js', configVersion: 1, bytes: 'one', current: false);
        $this->installModule('widgets/mcq.js', configVersion: 2, bytes: 'two');

        $this->assertSame(1, $this->inputs(self::pinnedEntry($old, configVersion: 1))['content']['widgets'][0]['configVersion']);

        $this->expectException(ConfigVersionMismatch::class);
        $this->inputs(self::pinnedEntry($old, configVersion: 2));
    }

    #[Test]
    public function two_versions_of_one_path_on_a_page_both_get_the_widgets_theme(): void
    {
        $old = $this->installModule('widgets/mcq.js', bytes: 'one', current: false);
        $new = $this->installModule('widgets/mcq.js', bytes: 'two');
        // A host themes a widget by its logical path and sees one row per path.
        $this->app->instance(HostThemes::class, new class implements HostThemes
        {
            public function for(Collection $installed): object
            {
                $row = $installed->get('widgets/mcq.js');

                return (object) [(string) $row->integrity => ['values' => (object) ['--wn-accent' => '#aa0000'], 'authorTheming' => false]];
            }
        });

        $tokens = $this->inputs(self::pinnedEntry($old, 'a'), self::pinnedEntry($new, 'b'))['tokens'];

        $this->assertEqualsCanonicalizing([(string) $old->integrity, (string) $new->integrity], array_keys((array) $tokens));
        $this->assertEquals($tokens->{(string) $new->integrity}, $tokens->{(string) $old->integrity});
    }
}
