<?php

namespace Tests\Feature\Grout;

use App\Models\WidgetTheme;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\Test;
use Tests\Feature\Grout\Concerns\AuthorsContent;
use Tests\TestCase;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * The Widgets page (WidgetThemeController): the host's theme values and author-theming switch per
 * installed widget, stored in widget_themes by the module's logical path. Local-only, like every
 * author route (D-10).
 */
class WidgetThemeTest extends TestCase
{
    use AuthorsContent;
    use RefreshDatabase;

    private const PAGE = '/author/widgets';

    private const SAVE = '/author/widgets/theme';

    private const MCQ = 'widgets/webnubs-widget-mcq.js';

    private const DECLARED = [
        ['name' => '--wn-accent', 'syntax' => '<color>', 'default' => '#154a9e', 'description' => 'Accent.'],
    ];

    protected function setUp(): void
    {
        parent::setUp();

        $this->setUpAuthoring();
        $this->authorWorld();
        InstalledModule::where('path', self::MCQ)->update(['tokens' => json_encode(self::DECLARED)]);
    }

    protected function tearDown(): void
    {
        $this->tearDownAuthoring();

        parent::tearDown();
    }

    private function widgetsData(string $html): object
    {
        $this->assertSame(1, preg_match('/<script type="application\/json" id="grout-widgets-data">(.*?)<\/script>/s', $html, $m));

        return json_decode($m[1], false, 512, JSON_THROW_ON_ERROR);
    }

    private function save(array|string $body): TestResponse
    {
        return $this->putRaw(self::SAVE, is_string($body) ? $body : json_encode($body, JSON_UNESCAPED_SLASHES));
    }

    #[Test]
    public function the_page_and_its_save_do_not_exist_unless_authoring_is_enabled(): void
    {
        config(['grout.authoring.enabled' => false]);

        $this->get(self::PAGE)->assertNotFound();
        $this->save(['path' => self::MCQ, 'values' => ['--wn-accent' => '#aa0000'], 'authorTheming' => true])->assertNotFound();
        $this->assertSame(0, WidgetTheme::count());
    }

    #[Test]
    public function the_page_lists_every_installed_widget_with_its_declarations_and_theme(): void
    {
        WidgetTheme::create(['path' => self::MCQ, 'values' => ['--wn-accent' => '#aa0000'], 'author_theming' => false]);

        $response = $this->get(self::PAGE)->assertOk();
        $data = $this->widgetsData($response->getContent());

        $paths = array_map(fn (object $w) => $w->path, $data->widgets);
        $this->assertEqualsCanonicalizing(InstalledModule::pluck('path')->all(), $paths);
        $titles = array_map(fn (object $w) => $w->title, $data->widgets);
        $sorted = $titles;
        sort($sorted);
        $this->assertSame($sorted, $titles);

        $mcq = collect($data->widgets)->firstWhere('path', self::MCQ);
        $this->assertSame('--wn-accent', $mcq->declarations[0]->name);
        $this->assertEquals((object) ['--wn-accent' => '#aa0000'], $mcq->values);
        $this->assertFalse($mcq->authorTheming);

        $other = collect($data->widgets)->firstWhere('path', 'widgets/webnubs-widget-container.js');
        $this->assertSame([], $other->declarations);
        $this->assertEquals(new \stdClass, $other->values);
        $this->assertTrue($other->authorTheming);

        $this->assertSame('/author/widgets/theme', parse_url($data->save->url, PHP_URL_PATH));
        $this->assertIsString($data->save->csrfToken);
        $response->assertSee('no authentication', false);
    }

    #[Test]
    public function the_author_index_links_to_it(): void
    {
        $this->get('/author')->assertOk()->assertSee('href="'.route('author.widgets').'"', false);
    }

    #[Test]
    public function a_save_stores_the_values_and_the_switch_and_a_second_replaces_them(): void
    {
        $this->save(['path' => self::MCQ, 'values' => ['--wn-accent' => '#aa0000'], 'authorTheming' => false])
            ->assertOk()->assertExactJson(['ok' => true]);

        $theme = WidgetTheme::where('path', self::MCQ)->sole();
        $this->assertSame(['--wn-accent' => '#aa0000'], $theme->values);
        $this->assertFalse($theme->author_theming);

        $this->save(['path' => self::MCQ, 'values' => new \stdClass, 'authorTheming' => true])->assertOk();

        $theme = WidgetTheme::where('path', self::MCQ)->sole();
        $this->assertSame([], $theme->values);
        $this->assertTrue($theme->author_theming);
    }

    #[Test]
    public function a_body_that_is_not_a_theme_is_malformed_and_stores_nothing(): void
    {
        $path = json_encode(self::MCQ, JSON_UNESCAPED_SLASHES);
        foreach ([
            '{nope',
            '[]',
            '{"path":'.$path.',"values":{}}',
            '{"path":'.$path.',"authorTheming":true}',
            '{"values":{},"authorTheming":true}',
            '{"path":'.$path.',"values":{},"authorTheming":true,"extra":1}',
            '{"path":'.$path.',"values":["#aa0000"],"authorTheming":true}',
            '{"path":'.$path.',"values":{"accent":"#aa0000"},"authorTheming":true}',
            '{"path":'.$path.',"values":{"--wn-accent":"'.str_repeat('a', 129).'"},"authorTheming":true}',
            '{"path":'.$path.',"values":{"--wn-accent":1},"authorTheming":true}',
            '{"path":'.$path.',"values":{},"authorTheming":"false"}',
            '{"path":1,"values":{},"authorTheming":true}',
        ] as $raw) {
            $this->save($raw)->assertStatus(422)->assertExactJson(['ok' => false, 'reason' => 'malformed']);
        }

        $this->assertSame(0, WidgetTheme::count());
    }

    #[Test]
    public function a_theme_for_a_widget_that_is_not_installed_is_refused(): void
    {
        $this->save(['path' => 'widgets/nothing-here.js', 'values' => ['--x' => '1px'], 'authorTheming' => true])
            ->assertStatus(422)->assertExactJson(['ok' => false, 'reason' => 'not-installed']);

        $this->assertSame(0, WidgetTheme::count());
    }

    #[Test]
    public function a_body_over_one_mebibyte_is_refused(): void
    {
        $this->save('{"path":"'.str_repeat('x', 1048576).'","values":{},"authorTheming":true}')->assertStatus(413);

        $this->assertSame(0, WidgetTheme::count());
    }
}
