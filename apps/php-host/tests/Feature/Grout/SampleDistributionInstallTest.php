<?php

namespace Tests\Feature\Grout;

use App\Models\InstalledModule;
use App\Models\InstalledModuleFile;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Process;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Tests\Feature\Grout\Concerns\InstallsDistributions;
use Tests\TestCase;

/**
 * The six real sample widget distributions install through the documented flags, from their
 * package roots in the workspace, into TEMP roots, then export and reinstall verified.
 *
 * A sample keeps its module and element manifest in `dist/` (build output) and its form schema
 * and field catalog at the package root, which is exactly what the flags exist to name. The
 * workspace directories are only ever read.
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
            ['container', 'flashcard', 'mcq', 'ordering', 'rating', 'short-answer'],
            array_map(fn (string $w) => [$w], ['container', 'flashcard', 'mcq', 'ordering', 'rating', 'short-answer']),
        );
    }

    #[Test]
    #[DataProvider('samples')]
    public function the_sample_distribution_installs_by_flags_and_round_trips_verified(string $widget): void
    {
        $workspace = rtrim((string) config('grout.workspace'), '/');
        $from = "{$workspace}/widgets/{$widget}";
        $module = "dist/webnubs-widget-{$widget}.js";

        if (! is_file("{$from}/{$module}") || ! is_file("{$from}/dist/custom-elements.json")) {
            $this->markTestSkipped("{$from}/dist holds no build output (dist/ is gitignored). Build the widget to run this.");
        }

        $node = Process::run(['node', '-e', "import('{$workspace}/packages/form-schema/node_modules/ajv/dist/2020.js').then(() => process.exit(0), () => process.exit(1))"]);
        $this->assertSame(0, $node->exitCode(),
            "node could not load Ajv from {$workspace}/packages/form-schema. Run `pnpm install` in the workspace. "
            .'node is already a prerequisite of this host, so this is a failure, not a skip.');

        [$exit, $output] = $this->install([
            '--trust-on-first-install' => true,
            '--module' => $module,
            '--elements' => 'dist/custom-elements.json',
            '--schema' => 'form-schema.json',
            '--i18n' => 'authoring',
        ], $from);

        $this->assertSame(0, $exit, $output);
        $path = "widgets/webnubs-widget-{$widget}.js";
        $row = InstalledModule::where('path', $path)->sole();
        $this->assertSame($module, $row->source);
        $this->assertSame(1, $row->config_version);
        $this->assertSame([], $row->custom_field_tags);
        $this->assertEqualsCanonicalizing(
            ['element-manifest ', 'form-schema ', 'catalog en'],
            $row->files->map(fn (InstalledModuleFile $f) => "{$f->role->value} {$f->locale}")->all(),
        );

        [$exit, $exported] = $this->export([$path]);
        $this->assertSame(0, $exit);
        file_put_contents("{$this->base}/{$widget}.json", $exported);

        [$exit, $output] = $this->install(['--manifest' => "{$this->base}/{$widget}.json"], $from);

        $this->assertSame(0, $exit, $output);
        $this->assertSame(4, substr_count($output, '| verified |'), $output);
        $this->assertStringNotContainsString('recorded', $output);
        foreach (InstalledModuleFile::all() as $f) {
            $this->assertTrue($f->integrity->matchesFile("{$this->authoring}/{$f->stored_path}"), $f->stored_path);
            $this->assertFileEquals("{$from}/{$f->source_path}", "{$this->authoring}/{$f->stored_path}");
        }
    }
}
