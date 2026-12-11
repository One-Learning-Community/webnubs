<?php

namespace Tests\Feature\Grout;

use App\Grout\Installer\ModuleInstaller;
use App\Models\ContentInstance;
use App\Models\InstalledModule;
use Database\Seeders\FillBlanksDemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;
use PHPUnit\Framework\Attributes\Test;
use Tests\Feature\Grout\Concerns\ComposesContent;
use Tests\TestCase;

/**
 * webnubs-fill-blanks, the second widget built from the nub kit, in this host: authored end to end
 * through `/author`, and seeded as `fill-blanks-demo` (typed) and `word-bank-demo`.
 *
 * The distribution attached is the nub's REAL form schema and catalog from the workspace's
 * `widgets/fill-blanks`; the module row is a fixture, as in TrueFalseNubTest.
 */
class FillBlanksNubTest extends TestCase
{
    use ComposesContent;
    use RefreshDatabase;

    private const NUB = 'widgets/webnubs-widget-fill-blanks.js';

    private const DEMOS = ['fill-blanks-demo', 'word-bank-demo'];

    private InstalledModule $nub;

    protected function setUp(): void
    {
        parent::setUp();

        $this->setUpAuthoring();
        $this->authorWorld();
        $this->nub = self::installNubRow();
        $this->attachDistribution($this->nub, 'fill-blanks');
    }

    protected function tearDown(): void
    {
        ContentInstance::flushEventListeners();
        $this->tearDownAuthoring();

        parent::tearDown();
    }

    #[Test]
    public function a_fill_blanks_nub_is_added_refused_until_its_passage_is_set_saved_and_published(): void
    {
        $workspace = rtrim((string) config('grout.workspace'), '/');
        $publicId = $this->createContent('Capitals');

        // 1. Added: an empty object config at the installed configVersion, nothing published.
        $widgetId = $this->addWidget($publicId, self::NUB, 'Capitals');
        $columns = self::columns($publicId);
        $this->assertSame('[]', $columns['widgets']);
        $this->assertStringContainsString('"config":{}', $columns['draft_widgets']);

        // 2. Publish is refused: `passage` is the one required field, with no default (MIGRATE-044).
        $answer = self::answer($this->op("/author/content/{$publicId}/publish")->assertOk());
        $this->assertFalse($answer->ok);
        $this->assertSame('MIGRATE-044', $answer->rule);
        $this->assertSame(['/passage'], array_map(fn ($problem) => $problem->pointer, $answer->problems));
        $this->assertSame($widgetId, $answer->problems[0]->widgetId);
        $this->assertSame($columns, self::columns($publicId), 'a refused publish writes nothing');

        // 3. The author page serves the nub's own schema and catalog bytes.
        $page = self::authorUrl($publicId, $widgetId);
        $data = $this->authorData($this->get($page)->assertOk()->getContent());
        $this->assertSame(file_get_contents("{$workspace}/widgets/fill-blanks/form-schema.json"), $this->get($data->files->formSchema)->assertOk()->getContent());
        $this->assertSame(file_get_contents("{$workspace}/widgets/fill-blanks/authoring/en.json"), $this->get($data->files->catalog)->assertOk()->getContent());

        // 4. An empty passage is refused by the schema's minLength (F-49), and writes nothing.
        $refused = self::answer($this->putRaw($page, json_encode(['config' => ['passage' => ''], 'configVersion' => 1]))->assertOk());
        $this->assertFalse($refused->ok);
        $this->assertSame('invalid', $refused->reason);
        $this->assertContains('/passage', array_column($refused->problems, 'pointer'));
        $this->assertSame($columns, self::columns($publicId));

        // 5. The word-bank demo config saves and publishes; the content page carries it.
        $config = self::demoConfig('word-bank-demo');
        $this->putRaw($page, json_encode(['config' => $config, 'configVersion' => 1], self::JSON_FLAGS))
            ->assertOk()->assertExactJson(['ok' => true]);
        $this->op("/author/content/{$publicId}/publish")->assertOk()->assertExactJson(['ok' => true]);

        $entry = self::contentData($this->get("/content/{$publicId}")->assertOk()->getContent())->content->widgets[0];
        $this->assertSame($widgetId, $entry->widgetId);
        $this->assertSame('./'.$this->nub->served_path, $entry->module->path);
        $this->assertSame(json_encode($config, self::JSON_FLAGS), json_encode($entry->config, self::JSON_FLAGS));
    }

    #[Test]
    public function the_seeder_creates_only_its_two_demos_idempotently_and_leaves_every_other_row_byte_identical(): void
    {
        ContentInstance::whereIn('public_id', self::DEMOS)->delete();
        $others = self::rowsExcept(self::DEMOS);
        $this->assertNotEmpty($others, 'the demo rows are present, so "untouched" is not vacuous');

        $this->seed(FillBlanksDemoSeeder::class);
        $first = DB::table('content_instances')->whereIn('public_id', self::DEMOS)->orderBy('public_id')->get();
        $this->seed(FillBlanksDemoSeeder::class);
        $second = DB::table('content_instances')->whereIn('public_id', self::DEMOS)->orderBy('public_id')->get();

        $this->assertSame($others, self::rowsExcept(self::DEMOS));
        $this->assertCount(2, $second);
        $this->assertSame($first->pluck('id')->all(), $second->pluck('id')->all());
        $this->assertSame($first->pluck('widgets')->all(), $second->pluck('widgets')->all());

        foreach ($second as $row) {
            $widgets = json_decode($row->widgets, false, 512, JSON_THROW_ON_ERROR);
            $this->assertCount(1, $widgets);
            $this->assertSame(self::NUB, $widgets[0]->module);
            $this->assertSame(1, $widgets[0]->configVersion);
            $this->assertSame(
                json_encode(self::demoConfig($row->public_id), self::JSON_FLAGS),
                json_encode($widgets[0]->config, self::JSON_FLAGS),
                "{$row->public_id}'s config is the nub's own literal, byte for byte",
            );
        }
    }

    #[Test]
    public function both_seeded_pages_render_the_webnubs_fill_blanks_entry(): void
    {
        $this->seed(FillBlanksDemoSeeder::class);

        foreach (self::DEMOS as $publicId) {
            $entry = self::contentData($this->get("/content/{$publicId}")->assertOk()->getContent())->content->widgets[0];
            $this->assertSame('./'.$this->nub->served_path, $entry->module->path);
            $this->assertSame((string) $this->nub->integrity, $entry->module->integrity);
        }
    }

    #[Test]
    public function the_database_seeder_runs_the_fill_blanks_seeder_after_the_true_false_seeder(): void
    {
        $source = (string) file_get_contents(database_path('seeders/DatabaseSeeder.php'));

        $trueFalse = strpos($source, 'TrueFalseDemoSeeder::class');
        $fillBlanks = strpos($source, 'FillBlanksDemoSeeder::class');
        $this->assertNotFalse($trueFalse);
        $this->assertNotFalse($fillBlanks);
        $this->assertGreaterThan($trueFalse, $fillBlanks);
    }

    // Helpers -------------------------------------------------------------------------------

    private static function installNubRow(): InstalledModule
    {
        $hex = hash('sha256', 'fixture:'.self::NUB);

        return InstalledModule::create([
            'path' => self::NUB,
            'served_path' => ModuleInstaller::servedPath(self::NUB, $hex),
            'integrity' => 'sha256-'.$hex,
            'title' => 'Fill in the blanks',
            'config_version' => 1,
        ]);
    }

    /**
     * A demo's config, read out of `widgets/fill-blanks/test/distribution.test.mjs` and
     * evaluated by node, so the seeder and the nub's configured grades cannot drift apart:
     * `fill-blanks-demo` is `demoConfig`, `word-bank-demo` is `wordBankConfig`.
     */
    private static function demoConfig(string $publicId): object
    {
        $source = (string) file_get_contents(rtrim((string) config('grout.workspace'), '/').'/widgets/fill-blanks/test/distribution.test.mjs');
        $pattern = $publicId === 'fill-blanks-demo'
            ? '/demoConfig:\s*(\{.*?\n  \}),/s'
            : '/const wordBankConfig = (\{.*?\n\});/s';
        self::assertSame(1, preg_match($pattern, $source, $m), "distribution.test.mjs declares {$publicId}'s literal");

        $result = Process::run(['node', '-e', 'process.stdout.write(JSON.stringify(('.$m[1].')))']);
        self::assertSame(0, $result->exitCode(), $result->errorOutput());

        return json_decode($result->output(), false, 512, JSON_THROW_ON_ERROR);
    }

    private static function contentData(string $html): object
    {
        preg_match('/<script type="application\/json" id="grout-data">(.*?)<\/script>/s', $html, $m);

        return json_decode($m[1] ?? 'null', false, 512, JSON_THROW_ON_ERROR);
    }

    /**
     * @param  list<string>  $publicIds
     * @return list<array<string, mixed>> every other content row, every column, as stored
     */
    private static function rowsExcept(array $publicIds): array
    {
        return DB::table('content_instances')->whereNotIn('public_id', $publicIds)->orderBy('id')->get()
            ->map(fn ($row) => (array) $row)->all();
    }
}
