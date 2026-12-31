<?php

namespace Tests\Feature\Grout;

use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Tests\Feature\Grout\Concerns\AuthorsContent;
use Tests\TestCase;
use WebNubs\Laravel\Authoring\WidgetName;
use WebNubs\Laravel\Registry\FileRole;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * FORM-042, FORM-043: a widget names itself with its form schema's root `x-grout.name`, a key in
 * its catalog, and grout-host shows that name wherever it lists or heads a widget, falling back to
 * the module's stored title (a manifest's title, or the file name). The fixture MCQ's stored title
 * is "Multiple choice question"; its real catalog names it "Multiple choice".
 */
class WidgetNameTest extends TestCase
{
    use AuthorsContent;
    use RefreshDatabase;

    private const MCQ = 'widgets/webnubs-widget-mcq.js';

    private const FLASHCARD = 'widgets/webnubs-widget-flashcard.js';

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

    private function nameOf(string $path, string $locale = 'en'): string
    {
        return app(WidgetName::class)->of(InstalledModule::where('path', $path)->firstOrFail(), $locale);
    }

    /** Attach a hand-written schema and English catalog to the flashcard fixture. */
    private function attachOwn(array $schema, array $catalog): array
    {
        $module = $this->modules[self::FLASHCARD];

        return [
            'formSchema' => $this->storeFile($module, FileRole::FormSchema, '', json_encode($schema)),
            'catalog' => $this->storeFile($module, FileRole::Catalog, 'en', json_encode((object) $catalog)),
        ];
    }

    #[Test]
    public function the_name_comes_from_the_widgets_own_catalog(): void
    {
        $this->assertSame('Multiple choice', $this->nameOf(self::MCQ));
    }

    #[Test]
    public function a_module_with_no_form_schema_keeps_its_stored_title(): void
    {
        $this->assertSame('Flashcards', $this->nameOf(self::FLASHCARD));
    }

    #[Test]
    public function a_locale_with_no_catalog_keeps_the_stored_title(): void
    {
        $this->assertSame('Multiple choice question', $this->nameOf(self::MCQ, 'fr'));
    }

    #[Test]
    public function a_schema_that_names_nothing_keeps_the_stored_title(): void
    {
        $this->attachOwn(['configVersion' => 1, 'type' => 'object'], ['x.label' => 'X']);

        $this->assertSame('Flashcards', $this->nameOf(self::FLASHCARD));
    }

    #[Test]
    public function a_key_the_catalog_lacks_renders_verbatim(): void
    {
        $this->attachOwn(['configVersion' => 1, 'type' => 'object', 'x-grout' => ['name' => 'deck.name']], []);

        $this->assertSame('deck.name', $this->nameOf(self::FLASHCARD));
    }

    #[Test]
    public function a_catalog_that_fails_verification_keeps_the_stored_title(): void
    {
        $catalog = InstalledModule::where('path', self::MCQ)->firstOrFail()
            ->files()->where('role', FileRole::Catalog)->firstOrFail();
        file_put_contents(config('filesystems.disks.grout_authoring.root')."/{$catalog->stored_path}", '{"mcq.name": "Tampered"}');

        $this->assertSame('Multiple choice question', $this->nameOf(self::MCQ));
    }

    #[Test]
    public function a_schema_that_is_not_json_keeps_the_stored_title(): void
    {
        $module = $this->modules[self::FLASHCARD];
        $this->storeFile($module, FileRole::FormSchema, '', '{not json');
        $this->storeFile($module, FileRole::Catalog, 'en', '{}');

        $this->assertSame('Flashcards', $this->nameOf(self::FLASHCARD));
    }

    #[Test]
    public function the_widgets_page_lists_by_name(): void
    {
        // A third-party name in lower case sorts among the rest, not after every capital.
        InstalledModule::where('path', self::FLASHCARD)->update(['title' => 'deck of cards']);
        $html = $this->get('/author/widgets')->assertOk()->getContent();
        $this->assertSame(1, preg_match('/<script type="application\/json" id="grout-widgets-data">(.*?)<\/script>/s', $html, $m));
        $widgets = json_decode($m[1], false, 512, JSON_THROW_ON_ERROR)->widgets;

        $titles = array_column(array_map(fn ($w) => (array) $w, $widgets), 'title', 'path');
        $this->assertSame('Multiple choice', $titles[self::MCQ]);
        $sorted = array_values($titles);
        usort($sorted, 'strcasecmp');
        $this->assertSame($sorted, array_values($titles), 'listed in the order of the names shown');
    }

    #[Test]
    public function new_content_offers_its_first_widget_by_name(): void
    {
        $this->get('/author')->assertOk()
            ->assertSeeInOrder(['Container</option>', 'Multiple choice</option>'], false)
            ->assertSee('<option value="'.self::MCQ.'">Multiple choice</option>', false)
            ->assertDontSee('Multiple choice question', false);
    }

    #[Test]
    public function the_author_page_names_each_widget_type(): void
    {
        $html = $this->get('/author/content/photosynthesis-demo')->assertOk()->getContent();

        $names = array_column(json_decode(json_encode($this->authorData($html)->widgetTypes), true), 'name', 'package');
        $this->assertSame('Multiple choice', $names['test-webnubs-widget-mcq']);
        $this->assertSame('Container', $names['test-webnubs-widget-container']);
    }
}
