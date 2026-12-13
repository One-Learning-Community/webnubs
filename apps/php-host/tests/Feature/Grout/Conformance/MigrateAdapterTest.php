<?php

namespace Tests\Feature\Grout\Conformance;

use App\Grout\Authoring\MigrationRunFailed;
use App\Grout\Authoring\MigrationRunner;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Component\Process\ExecutableFinder;
use Tests\TestCase;

/**
 * `grout:conformance:migrate` (D-05) and the service under it, MigrationRunner: the author
 * page's openEntry, run with node under its permission model over a `data:text/javascript`
 * records module. The adapter hands the runner's warnings back verbatim.
 */
class MigrateAdapterTest extends TestCase
{
    private string $base;

    protected function setUp(): void
    {
        parent::setUp();

        if ((new ExecutableFinder)->find('node') === null) {
            $this->markTestSkipped('node is not on PATH, so the migration runner cannot run here.');
        }
        if (! is_file(config('grout.workspace').'/packages/editor/dist/open.js')) {
            $this->markTestSkipped('The editor is not built; run `pnpm --filter @webnubs/editor build` in the workspace.');
        }

        config(['grout.conformance.enabled' => true]);
        $this->base = sys_get_temp_dir().'/grout-migrate-'.bin2hex(random_bytes(4));
        File::ensureDirectoryExists($this->base);
    }

    protected function tearDown(): void
    {
        if (isset($this->base)) {
            File::deleteDirectory($this->base);
        }

        parent::tearDown();
    }

    #[Test]
    public function the_real_runner_applies_a_step_and_reports_it_verbatim(): void
    {
        $records = 'export const migrations = [{version: 2, changelog: "Added shuffle.", lossy: true, migrate: (c) => ({...c, shuffle: false})}];';

        [$status, $answer] = $this->adapter(self::request($records, (object) ['a' => 1], 1, 2));

        $this->assertSame(0, $status);
        $this->assertSame('migrated', $answer->outcome);
        $this->assertEquals((object) ['a' => 1, 'shuffle' => false], $answer->config);
        $this->assertEquals([(object) [
            'kind' => 'applied', 'fromVersion' => 1, 'toVersion' => 2, 'changelog' => 'Added shuffle.', 'lossy' => true,
        ]], $answer->warnings);
    }

    #[Test]
    public function an_empty_object_config_stays_an_object(): void
    {
        [, $answer] = $this->adapter(self::request('export const migrations = [];', new \stdClass, 1, 1));

        $this->assertSame('{"outcome":"migrated","config":{},"warnings":[]}', $this->lastOutput);
        $this->assertEquals(new \stdClass, $answer->config);
    }

    #[Test]
    public function the_adapter_answers_with_whatever_the_containers_runner_returns(): void
    {
        $script = "{$this->base}/stand-in-runner.mjs";
        file_put_contents($script, <<<'JS'
            const chunks = [];
            for await (const chunk of process.stdin) chunks.push(chunk);
            const input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            process.stdout.write(JSON.stringify({ config: input.config, warnings: [{ kind: 'stand-in-sentinel' }] }));
            JS);
        $this->app->bind(MigrationRunner::class, fn () => new MigrationRunner(
            $script, (string) config('grout.workspace'),
        ));

        [$status, $answer] = $this->adapter(self::request('export const migrations = [];', (object) ['a' => 1], 1, 2));

        $this->assertSame(0, $status);
        $this->assertEquals([(object) ['kind' => 'stand-in-sentinel']], $answer->warnings);
    }

    #[Test]
    public function a_records_module_with_no_migrations_array_is_refused_as_the_author_page_refuses_it(): void
    {
        // The editor opens through resolveBundle (@webnubs/editor/open), which
        // refuses a migrations entry that exports no `migrations` array before any chain runs.
        // The server-side open path must refuse it too, rather than run an absent chain as a gap.
        foreach ([
            'export const records = [{version: 2, changelog: "c", migrate: (c) => c}];',
            'export const migrations = "not a list";',
        ] as $records) {
            try {
                app(MigrationRunner::class)->run('data:text/javascript;base64,'.base64_encode($records), new \stdClass, 1, 2);
                $this->fail("opened: {$records}");
            } catch (MigrationRunFailed $e) {
                $this->assertStringContainsString('its migrations entry point published no records', $e->getMessage());
            }
        }

        $this->expectException(MigrationRunFailed::class);
        $this->adapter(self::request('export const records = [];', new \stdClass, 1, 1));
    }

    #[Test]
    public function node_may_read_only_the_script_and_the_editors_built_dist(): void
    {
        Process::fake(['*' => Process::result(output: '{"config":{},"warnings":[]}')]);
        $workspace = (string) config('grout.workspace');
        $dist = realpath("{$workspace}/packages/editor/dist");
        $script = realpath(base_path('scripts/run-migrations.mjs'));

        app(MigrationRunner::class)->run(null, new \stdClass, 1, 1);

        Process::assertRan(function ($process) use ($dist, $script) {
            $reads = array_values(array_filter($process->command, fn ($a) => str_starts_with($a, '--allow-fs-read=')));

            return $reads === ["--allow-fs-read={$script}", "--allow-fs-read={$dist}"]
                && $process->command[array_key_last($process->command)] === "{$dist}/open.js";
        });
    }

    #[Test]
    public function an_unbuilt_editor_is_refused_with_the_command_that_builds_it(): void
    {
        $workspace = "{$this->base}/workspace";
        File::ensureDirectoryExists($workspace);
        $runner = new MigrationRunner(base_path('scripts/run-migrations.mjs'), $workspace);

        try {
            $runner->run(null, new \stdClass, 1, 1);
            $this->fail('ran with no editor build');
        } catch (MigrationRunFailed $e) {
            $this->assertStringContainsString('pnpm --filter @webnubs/editor build', $e->getMessage());
        }
    }

    #[Test]
    public function a_records_url_that_is_not_data_javascript_is_refused_before_node_runs(): void
    {
        foreach (['https://example.invalid/records.js', 'file:///etc/passwd', 'data:text/plain;base64,eA=='] as $url) {
            try {
                app(MigrationRunner::class)->run($url, new \stdClass, 1, 2);
                $this->fail("{$url} was run");
            } catch (MigrationRunFailed $e) {
                $this->assertStringContainsString('not a data:text/javascript URL', $e->getMessage());
            }
        }

        $this->expectException(MigrationRunFailed::class);
        $this->adapter(['ask' => 'run', 'recordsModule' => 'https://example.invalid/records.js', 'config' => new \stdClass, 'declaredVersion' => 1, 'targetVersion' => 2]);
    }

    #[Test]
    public function a_records_module_that_writes_a_file_is_denied_by_the_permission_model(): void
    {
        $target = "{$this->base}/written-by-records.txt";
        $records = "import { writeFileSync } from 'node:fs'; writeFileSync(".json_encode($target).", 'x'); export const migrations = [];";

        try {
            app(MigrationRunner::class)->run('data:text/javascript;base64,'.base64_encode($records), new \stdClass, 1, 2);
            $this->fail('a records module wrote a file');
        } catch (MigrationRunFailed $e) {
            $this->assertStringContainsString('ERR_ACCESS_DENIED', $e->getMessage());
        }
        $this->assertFileDoesNotExist($target);
    }

    #[Test]
    public function an_ask_other_than_run_or_non_json_input_exits_non_zero(): void
    {
        foreach (['{nope', '[]', '{"ask":"open","recordsModule":null,"config":{},"declaredVersion":1,"targetVersion":1}'] as $raw) {
            $this->app->instance('grout.conformance.stdin', fn () => $raw);
            $this->assertNotSame(0, Artisan::call('grout:conformance:migrate'), $raw);
        }
    }

    private string $lastOutput = '';

    /** @return array{0: int, 1: object} */
    private function adapter(array $request): array
    {
        $json = json_encode($request, JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        $this->app->instance('grout.conformance.stdin', fn () => $json);
        $status = Artisan::call('grout:conformance:migrate');
        $this->lastOutput = Artisan::output();

        return [$status, json_decode($this->lastOutput, false, flags: JSON_THROW_ON_ERROR)];
    }

    private static function request(string $records, mixed $config, int $declared, int $target): array
    {
        return [
            'ask' => 'run',
            'recordsModule' => 'data:text/javascript;base64,'.base64_encode($records),
            'config' => $config,
            'declaredVersion' => $declared,
            'targetVersion' => $target,
        ];
    }
}
