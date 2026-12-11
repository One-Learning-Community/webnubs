<?php

namespace Tests\Feature\Grout;

use App\Grout\Installer\ModuleInstaller;
use App\Models\ContentInstance;
use App\Models\InstalledModule;
use Database\Seeders\TrueFalseDemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;
use PHPUnit\Framework\Attributes\Test;
use Tests\Feature\Grout\Concerns\ComposesContent;
use Tests\TestCase;

/**
 * webnubs-true-false, the first widget built from the nub kit, in this
 * host: authored end to end through `/author`, and seeded as `true-false-demo`.
 *
 * The kit ships every nub with a form schema, so a composed kit nub is authorable, where a
 * schema-less module is not (F-59). The distribution attached here is the nub's REAL form schema
 * and catalog from the workspace's `widgets/true-false`, recorded as the installer records them.
 * The module row itself is a fixture, as for the sample widgets (InstallsSampleModules): a page
 * test asserts that the page emits what the install record says.
 */
class TrueFalseNubTest extends TestCase
{
    use ComposesContent;
    use RefreshDatabase;

    private const NUB = 'widgets/webnubs-widget-true-false.js';

    private InstalledModule $nub;

    protected function setUp(): void
    {
        parent::setUp();

        $this->setUpAuthoring();
        $this->authorWorld();
        $this->nub = self::installNubRow();
        $this->attachDistribution($this->nub, 'true-false');
    }

    protected function tearDown(): void
    {
        ContentInstance::flushEventListeners();
        $this->tearDownAuthoring();

        parent::tearDown();
    }

    // Authoring through /author -------------------------------------------------------------

    #[Test]
    public function a_kit_nub_is_added_refused_until_its_statement_and_answer_are_set_saved_and_published(): void
    {
        $workspace = rtrim((string) config('grout.workspace'), '/');
        $publicId = $this->createContent('Boiling point');

        // 1. Added: an empty object config at the installed configVersion, nothing published.
        $widgetId = $this->addWidget($publicId, self::NUB, 'Boiling point');
        $columns = self::columns($publicId);
        $this->assertSame('[]', $columns['widgets']);
        $this->assertStringContainsString('"config":{}', $columns['draft_widgets']);
        $draft = json_decode($columns['draft_widgets'], false, 512, JSON_THROW_ON_ERROR);
        $this->assertCount(1, $draft);
        $this->assertSame($widgetId, $draft[0]->widgetId);
        $this->assertSame(self::NUB, $draft[0]->module);
        $this->assertSame(1, $draft[0]->configVersion);

        // 2. Publish is refused: `statement` and `answer` are required with no default (MIGRATE-044).
        $answer = self::answer($this->op("/author/content/{$publicId}/publish")->assertOk());
        $this->assertFalse($answer->ok);
        $this->assertSame('MIGRATE-044', $answer->rule);
        $pointers = [];
        foreach ($answer->problems as $problem) {
            $this->assertSame('MIGRATE-044', $problem->rule);
            $this->assertSame($widgetId, $problem->widgetId);
            $this->assertSame(route('author.widget.show', ['content' => $publicId, 'widget' => $widgetId]), $problem->editUrl);
            $pointers[] = $problem->pointer;
        }
        sort($pointers);
        $this->assertSame(['/answer', '/statement'], $pointers);
        $this->assertSame($columns, self::columns($publicId), 'a refused publish writes nothing');

        // 3. The author page opens, and serves the nub's own schema and catalog bytes.
        $page = self::authorUrl($publicId, $widgetId);
        $data = $this->authorData($this->get($page)->assertOk()->getContent());
        $this->assertSame($widgetId, $data->widget->widgetId);
        $this->assertEquals((object) ['path' => self::NUB, 'configVersion' => 1, 'customFieldTags' => []], $data->module);
        $this->assertSame(file_get_contents("{$workspace}/widgets/true-false/form-schema.json"), $this->get($data->files->formSchema)->assertOk()->getContent());
        $this->assertSame(file_get_contents("{$workspace}/widgets/true-false/authoring/en.json"), $this->get($data->files->catalog)->assertOk()->getContent());

        // 4. An empty statement is refused by the schema's minLength (F-49), and writes nothing.
        $refused = self::answer($this->putRaw($page, json_encode(['config' => ['statement' => '', 'answer' => true], 'configVersion' => 1]))->assertOk());
        $this->assertFalse($refused->ok);
        $this->assertSame('invalid', $refused->reason);
        $this->assertContains('/statement', array_column($refused->problems, 'pointer'));
        $this->assertSame($columns, self::columns($publicId));

        // 5. The demo config saves, and joins the draft; the published copy is untouched.
        $config = self::demoConfig();
        $this->putRaw($page, json_encode(['config' => $config, 'configVersion' => 1], self::JSON_FLAGS))
            ->assertOk()->assertExactJson(['ok' => true]);
        $this->assertSame('[]', self::columns($publicId)['widgets']);
        $this->assertSame(json_encode($config, self::JSON_FLAGS), json_encode(self::draft($publicId)[0]['config'], self::JSON_FLAGS));

        // 6. Publish succeeds.
        $this->op("/author/content/{$publicId}/publish")->assertOk()->assertExactJson(['ok' => true]);
        $this->assertNull(self::columns($publicId)['draft_widgets']);

        // 7. The content page carries the entry with the saved config.
        $entry = self::contentData($this->get("/content/{$publicId}")->assertOk()->getContent())->content->widgets[0];
        $this->assertSame($widgetId, $entry->widgetId);
        $this->assertSame(1, $entry->configVersion);
        $this->assertSame('./'.$this->nub->served_path, $entry->module->path);
        $this->assertSame(json_encode($config, self::JSON_FLAGS), json_encode($entry->config, self::JSON_FLAGS));
    }

    // Seeding -------------------------------------------------------------------------------

    #[Test]
    public function the_seeder_creates_only_true_false_demo_idempotently_and_leaves_every_other_row_byte_identical(): void
    {
        ContentInstance::where('public_id', 'true-false-demo')->delete();
        $others = self::rowsExcept('true-false-demo');
        $this->assertNotEmpty($others, 'the demo rows are present, so "untouched" is not vacuous');

        $this->seed(TrueFalseDemoSeeder::class);
        $first = DB::table('content_instances')->where('public_id', 'true-false-demo')->sole();
        $this->seed(TrueFalseDemoSeeder::class);
        $second = DB::table('content_instances')->where('public_id', 'true-false-demo')->sole();

        $this->assertSame($others, self::rowsExcept('true-false-demo'));
        $this->assertSame($first->id, $second->id);
        $this->assertSame($first->widgets, $second->widgets);
        $this->assertSame('True or false check', $second->title);
        $this->assertSame(1, (int) $second->schema_version);

        $widgets = json_decode($second->widgets, false, 512, JSON_THROW_ON_ERROR);
        $this->assertCount(1, $widgets);
        $this->assertSame('boiling-point-statement', $widgets[0]->widgetId);
        $this->assertSame(self::NUB, $widgets[0]->module);
        $this->assertSame(1, $widgets[0]->configVersion);
        $this->assertSame(
            json_encode(self::demoConfig(), self::JSON_FLAGS),
            json_encode($widgets[0]->config, self::JSON_FLAGS),
            'the seeded config is the nub\'s own demoConfig, byte for byte',
        );
    }

    #[Test]
    public function the_seeded_page_renders_the_webnubs_true_false_entry(): void
    {
        $this->seed(TrueFalseDemoSeeder::class);

        $html = $this->get('/content/true-false-demo')->assertOk()->getContent();

        $entry = self::contentData($html)->content->widgets[0];
        $this->assertSame('boiling-point-statement', $entry->widgetId);
        $this->assertSame('./'.$this->nub->served_path, $entry->module->path);
        $this->assertSame((string) $this->nub->integrity, $entry->module->integrity);
        $this->assertStringEndsWith('/webnubs-widget-true-false.js', $this->nub->served_path);
    }

    #[Test]
    public function the_database_seeder_runs_the_true_false_seeder_after_the_demo_seeder(): void
    {
        $source = (string) file_get_contents(database_path('seeders/DatabaseSeeder.php'));

        $demo = strpos($source, 'DemoContentSeeder::class');
        $trueFalse = strpos($source, 'TrueFalseDemoSeeder::class');
        $this->assertNotFalse($demo);
        $this->assertNotFalse($trueFalse);
        $this->assertGreaterThan($demo, $trueFalse);
    }

    // Helpers -------------------------------------------------------------------------------

    private static function installNubRow(): InstalledModule
    {
        $hex = hash('sha256', 'fixture:'.self::NUB);

        return InstalledModule::create([
            'path' => self::NUB,
            'served_path' => ModuleInstaller::servedPath(self::NUB, $hex),
            'integrity' => 'sha256-'.$hex,
            'title' => 'True or false',
            'config_version' => 1,
        ]);
    }

    /**
     * The nub's own `demoConfig`, read out of `widgets/true-false/test/distribution.test.mjs` and
     * evaluated by node, so the seeder and the nub's configured grade cannot drift apart.
     */
    private static function demoConfig(): object
    {
        $source = (string) file_get_contents(rtrim((string) config('grout.workspace'), '/').'/widgets/true-false/test/distribution.test.mjs');
        self::assertSame(1, preg_match('/demoConfig:\s*(\{.*?\n  \}),/s', $source, $m), 'distribution.test.mjs declares a demoConfig literal');

        $result = Process::run(['node', '-e', 'process.stdout.write(JSON.stringify(('.$m[1].')))']);
        self::assertSame(0, $result->exitCode(), $result->errorOutput());

        return json_decode($result->output(), false, 512, JSON_THROW_ON_ERROR);
    }

    private static function contentData(string $html): object
    {
        preg_match('/<script type="application\/json" id="grout-data">(.*?)<\/script>/s', $html, $m);

        return json_decode($m[1] ?? 'null', false, 512, JSON_THROW_ON_ERROR);
    }

    /** @return list<array<string, mixed>> every content row but $publicId's, every column, as stored */
    private static function rowsExcept(string $publicId): array
    {
        return DB::table('content_instances')->where('public_id', '!=', $publicId)->orderBy('id')->get()
            ->map(fn ($row) => (array) $row)->all();
    }
}
