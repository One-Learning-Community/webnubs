<?php

namespace Tests\Feature\Grout;

use App\Grout\Authoring\AuthoringViewerInputs;
use App\Models\ContentInstance;
use App\Models\WidgetTheme;
use Database\Seeders\DemoContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;
use WebNubs\Laravel\Delivery\Page\ViewerInputs;
use WebNubs\Laravel\Integrity\Integrity;
use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * A host's theme for a widget (widget_themes, keyed by the module's logical path) reaches every
 * viewer this host boots as createViewer's `tokens` option, keyed by the installed digest
 * (ENVELOPE-038).
 */
class WidgetThemeViewerTest extends TestCase
{
    use RefreshDatabase;

    private const INTEGRITY = 'sha256-ebfec892542704dd1f8683d2334f518ff2d491dec7f5d614e2bc643e19b7d6b9';

    private const PATH = 'widgets/webnubs-widget-mcq.js';

    private const ORIGIN = 'https://grout-host.test';

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(DemoContentSeeder::class);
        InstalledModule::create([
            'path' => self::PATH,
            'name' => 'test-'.basename(self::PATH, '.js'),
            'disk' => 'public',
            'externals' => [],
            'served_path' => Installer::servedPath(self::PATH, Integrity::parse(self::INTEGRITY)->digest),
            'integrity' => self::INTEGRITY,
            'title' => 'Multiple choice question',
        ]);
    }

    private function theme(array $values = ['--wn-accent' => '#aa0000'], bool $authorTheming = false): void
    {
        WidgetTheme::create(['path' => self::PATH, 'values' => $values, 'author_theming' => $authorTheming]);
    }

    /** The raw `grout-data` text and its decoded form. */
    private function groutData(string $html): array
    {
        $this->assertSame(1, preg_match('/<script type="application\/json" data-grout-data>(.*?)<\/script>/s', $html, $m));

        return [$m[1], json_decode($m[1], true, flags: JSON_THROW_ON_ERROR)];
    }

    #[Test]
    public function the_content_page_carries_the_hosts_values_keyed_by_the_installed_digest(): void
    {
        $this->theme();

        [, $data] = $this->groutData($this->get('/content/photosynthesis-demo')->getContent());

        $this->assertSame(
            [self::INTEGRITY => ['values' => ['--wn-accent' => '#aa0000'], 'authorTheming' => false]],
            $data['tokens'],
        );
    }

    #[Test]
    public function the_framed_page_carries_them_too(): void
    {
        config(['app.url' => self::ORIGIN, 'webnubs.delivery.isolation' => 'frame']);
        $this->theme();

        [, $data] = $this->groutData($this->get(self::ORIGIN.'/grout/frame/photosynthesis-demo')->assertOk()->getContent());

        $this->assertSame(
            [self::INTEGRITY => ['values' => ['--wn-accent' => '#aa0000'], 'authorTheming' => false]],
            $data['tokens'],
        );
    }

    #[Test]
    public function with_no_theme_the_option_is_an_empty_object(): void
    {
        [$raw] = $this->groutData($this->get('/content/photosynthesis-demo')->getContent());

        $this->assertStringContainsString('"tokens":{}', $raw);
    }

    #[Test]
    public function a_theme_with_no_values_still_carries_an_object(): void
    {
        $this->theme([], true);

        [$raw] = $this->groutData($this->get('/content/photosynthesis-demo')->getContent());

        $this->assertStringContainsString('"values":{},"authorTheming":true', $raw);
    }

    #[Test]
    public function a_theme_for_a_module_that_is_not_installed_is_not_emitted(): void
    {
        WidgetTheme::create(['path' => 'widgets/nothing-here.js', 'values' => ['--x' => '1px'], 'author_theming' => true]);

        [$raw] = $this->groutData($this->get('/content/photosynthesis-demo')->getContent());

        $this->assertStringContainsString('"tokens":{}', $raw);
    }

    #[Test]
    public function the_author_preview_carries_them(): void
    {
        $this->theme();
        $content = ContentInstance::where('public_id', 'photosynthesis-demo')->firstOrFail();

        // What AuthorController hands the editor's preview: the package's resolution of the authoring copy.
        $preview = app(ViewerInputs::class)->forEntries($content->public_id, $content->schema_version, $content->authoringWidgets(), false);

        $this->assertEquals(
            (object) [self::INTEGRITY => ['values' => (object) ['--wn-accent' => '#aa0000'], 'authorTheming' => false]],
            $preview['tokens'],
        );
    }

    #[Test]
    public function host_theme_answers_the_defaults_without_a_row_and_the_stored_values_with_one(): void
    {
        $viewer = app(AuthoringViewerInputs::class);
        $this->assertSame(['values' => [], 'authorTheming' => true], $viewer->hostTheme(self::PATH));

        $this->theme(['--wn-accent' => '#aa0000'], false);
        $this->assertSame(['values' => ['--wn-accent' => '#aa0000'], 'authorTheming' => false], $viewer->hostTheme(self::PATH));
    }
}
