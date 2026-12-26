<?php

namespace Tests\Feature\Grout;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Process;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Tests\Feature\Grout\Concerns\InstallsDistributions;
use Tests\TestCase;
use WebNubs\Laravel\Registry\Models\InstalledModule;
use WebNubs\Laravel\Registry\Models\InstalledModuleFile;

/**
 * The six real sample widget distributions install from their package roots in the
 * workspace, trusted on first install from each one's own `grout.json`, into TEMP roots, then
 * export and reinstall verified.
 *
 * A sample keeps its module in `dist/` (build output), and its element manifest, form schema and
 * field catalog at the package root, which is exactly what its `grout.json` names. The workspace
 * directories are only ever read.
 *
 * Skipped, saying why, only when a widget's `dist/` build output is absent (`dist` is
 * gitignored). A missing node or Ajv is a failure with instructions, not a skip, as in
 * SeededConfigSchemaTest.
 */
class SampleDistributionInstallTest extends TestCase
{
    use InstallsDistributions;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->setUpDistributionRoots();
    }

    protected function tearDown(): void
    {
        $this->tearDownDistributionRoots();

        parent::tearDown();
    }

    /** @return array<string, array{string}> */
    public static function samples(): array
    {
        return array_combine(
            ['audio', 'container', 'flashcard', 'image-hotspots', 'mcq', 'ordering', 'rating', 'short-answer'],
            array_map(fn (string $w) => [$w], ['audio', 'container', 'flashcard', 'image-hotspots', 'mcq', 'ordering', 'rating', 'short-answer']),
        );
    }

    #[Test]
    #[DataProvider('samples')]
    public function the_sample_distribution_installs_from_its_grout_json_and_round_trips_verified(string $widget): void
    {
        $workspace = rtrim((string) config('grout.workspace'), '/');
        $from = "{$workspace}/widgets/{$widget}";
        $module = "dist/webnubs-widget-{$widget}.js";

        if (! is_file("{$from}/{$module}")) {
            $this->markTestSkipped("{$from}/dist holds no build output (dist/ is gitignored). Build the widget to run this.");
        }

        $node = Process::run(['node', '-e', "import('{$workspace}/packages/form-schema/node_modules/ajv/dist/2020.js').then(() => process.exit(0), () => process.exit(1))"]);
        $this->assertSame(0, $node->exitCode(),
            "node could not load Ajv from {$workspace}/packages/form-schema. Run `pnpm install` in the workspace. "
            .'node is already a prerequisite of this host, so this is a failure, not a skip.');

        [$exit, $output] = $this->install(['--trust-on-first-install' => true], $from);

        $this->assertSame(0, $exit, $output);
        $path = "widgets/webnubs-widget-{$widget}.js";
        $row = InstalledModule::where('path', $path)->sole();
        $this->assertSame($module, $row->source);
        // Each widget's own revision, from its form schema (the stepper is at 2 since it places its steps with slot fields).
        $this->assertSame(json_decode((string) file_get_contents(config('grout.workspace')."/widgets/{$widget}/form-schema.json"))->configVersion, $row->config_version);
        // Only a widget with its own editor control ships an authoring module, and the tags it
        // may put in an editor are the ones its descriptor lists (AUTHORING-004).
        $controls = $widget === 'image-hotspots' ? ['webnubs-image-hotspots-placement'] : [];
        $this->assertSame($controls, $row->custom_field_tags);
        $authoring = $controls === [] ? [] : ['authoring-module '];
        // A widget past its first revision ships its upgrade steps too.
        $migrations = [...($row->config_version > 1 ? ['migrations '] : []), ...$authoring];
        $this->assertEqualsCanonicalizing(
            ['element-manifest ', 'form-schema ', 'catalog en', ...$migrations],
            $row->files->map(fn (InstalledModuleFile $f) => "{$f->role->value} {$f->locale}")->all(),
        );

        [$exit, $exported] = $this->export([$path]);
        $this->assertSame(0, $exit);
        file_put_contents("{$this->base}/{$widget}.json", $exported);

        [$exit, $output] = $this->install(['--manifest' => "{$this->base}/{$widget}.json"], $from);

        $this->assertSame(0, $exit, $output);
        $this->assertSame(4 + count($migrations), substr_count($output, '| verified |'), $output);
        $this->assertStringNotContainsString('recorded', $output);
        foreach (InstalledModuleFile::all() as $f) {
            $this->assertTrue($f->integrity->matchesFile("{$this->authoring}/{$f->stored_path}"), $f->stored_path);
            $this->assertFileEquals("{$from}/{$f->source_path}", "{$this->authoring}/{$f->stored_path}");
        }
    }
}
