<?php

namespace Tests\Feature\Grout;

use App\Grout\Runtime\RuntimeBuilds;
use App\Grout\Runtime\RuntimeManifest;
use App\Grout\Runtime\RuntimeNotBuilt;
use App\Grout\Viewer\HostAsset;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\File;
use InvalidArgumentException;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use RuntimeException;
use Symfony\Component\Process\ExecutableFinder;
use Tests\TestCase;
use WebNubs\Laravel\Support\Filesystems;

/**
 * MODULE-023's "pinned immutable URL" for the runtime, and digest-versioned host assets.
 * Everything here writes under a per-test temp root, never under public/ or storage/.
 */
class ImmutableAssetsTest extends TestCase
{
    private string $root;

    protected function setUp(): void
    {
        parent::setUp();

        $this->root = sys_get_temp_dir().'/grout-immutable-'.bin2hex(random_bytes(4));
        File::ensureDirectoryExists($this->root);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->root);

        parent::tearDown();
    }

    #[Test]
    public function the_tree_digest_is_16_hex_and_independent_of_write_order(): void
    {
        $a = $this->tree('a', ['x.js' => 'x', 'sub/y.js' => 'y', 'z.js' => 'z']);
        $b = $this->tree('b', ['z.js' => 'z', 'sub/y.js' => 'y', 'x.js' => 'x']);

        $this->assertMatchesRegularExpression('/^[0-9a-f]{16}$/', RuntimeBuilds::treeDigest($a));
        $this->assertSame(RuntimeBuilds::treeDigest($a), RuntimeBuilds::treeDigest($b));
    }

    #[Test]
    public function the_tree_digest_changes_with_one_byte_or_a_rename(): void
    {
        $base = RuntimeBuilds::treeDigest($this->tree('a', ['x.js' => 'xx', 'y.js' => 'y']));

        $this->assertNotSame($base, RuntimeBuilds::treeDigest($this->tree('b', ['x.js' => 'xy', 'y.js' => 'y'])));
        $this->assertNotSame($base, RuntimeBuilds::treeDigest($this->tree('c', ['w.js' => 'xx', 'y.js' => 'y'])));
        // Framing: moving a byte from one file's end to the next file's start is a different set.
        $this->assertNotSame($base, RuntimeBuilds::treeDigest($this->tree('d', ['x.js' => 'x', 'y.js' => 'xy'])));
    }

    #[Test]
    public function the_tree_digest_refuses_a_symlink(): void
    {
        $dir = $this->tree('a', ['x.js' => 'x']);
        symlink("{$dir}/x.js", "{$dir}/link.js");

        $this->expectException(RuntimeException::class);
        RuntimeBuilds::treeDigest($dir);
    }

    #[Test]
    public function publishing_moves_the_staging_set_to_its_digest_directory_and_records_it(): void
    {
        $builds = $this->builds();
        $staging = $this->staged($builds, ['lit.js' => 'lit', 'shared-a.js' => 'shared']);
        $id = RuntimeBuilds::treeDigest($staging);

        $result = $builds->publish($staging);

        $this->assertSame(['build' => $id, 'published' => true, 'activated' => true], $result);
        $this->assertSame('lit', file_get_contents("{$this->root}/public/runtime/{$id}/lit.js"));
        $this->assertSame('shared', file_get_contents("{$this->root}/public/runtime/{$id}/shared-a.js"));
        $this->assertSame('{"build":"'.$id.'"}', file_get_contents($this->record()));
        $this->assertDirectoryDoesNotExist($staging);
        $this->assertSame($id, $builds->active());
        $this->assertSame(['runtime', "runtime/{$id}", "runtime/{$id}/lit.js", "runtime/{$id}/shared-a.js"], InstallCommandTest::entriesUnder("{$this->root}/public"));
        $this->assertSame([], InstallCommandTest::entriesUnder($this->stagingRoot()));
    }

    #[Test]
    public function a_staging_directory_is_fresh_and_outside_the_web_root(): void
    {
        $builds = $this->builds();
        $one = $builds->newStagingDir();
        $two = $builds->newStagingDir();

        $this->assertDirectoryExists($one);
        $this->assertNotSame($one, $two);
        $this->assertStringStartsWith($this->stagingRoot().'/', $one);
        $this->assertStringStartsNotWith("{$this->root}/public/", $one);
        $this->assertSame(['runtime'], InstallCommandTest::entriesUnder("{$this->root}/public"));
    }

    #[Test]
    public function a_build_in_progress_or_failed_puts_nothing_under_public(): void
    {
        // A stand-in for node: it lists what public/ holds MID-BUILD, writes a partial file
        // into the staging directory it was given, and fails.
        $workspace = "{$this->root}/workspace";
        File::ensureDirectoryExists($workspace);
        touch("{$workspace}/pnpm-workspace.yaml");
        config(['grout.workspace' => $workspace]);

        $bin = "{$this->root}/bin";
        File::ensureDirectoryExists($bin);
        file_put_contents("{$bin}/node", implode("\n", [
            '#!/bin/sh',
            'find "$PROBE_PUBLIC" -mindepth 1 > "$PROBE_OUT" 2>/dev/null',
            'echo "GROUT_OUT=$GROUT_OUT" >> "$PROBE_OUT"',
            'mkdir -p "$GROUT_OUT" && echo partial > "$GROUT_OUT/lit.js"',
            'exit 1',
            '',
        ]));
        chmod("{$bin}/node", 0o755);

        $this->app->instance(RuntimeBuilds::class, $this->builds());
        $probe = "{$this->root}/probe.txt";
        $status = $this->withEnv(
            ['PATH' => "{$bin}:".getenv('PATH'), 'PROBE_PUBLIC' => "{$this->root}/public", 'PROBE_OUT' => $probe],
            fn () => Artisan::call('grout:runtime'),
        );

        $this->assertSame(1, $status);
        $lines = file($probe, FILE_IGNORE_NEW_LINES);
        $out = substr((string) array_pop($lines), strlen('GROUT_OUT='));
        $this->assertStringStartsWith($this->stagingRoot().'/', $out);
        $this->assertSame(["{$this->root}/public/runtime"], $lines, 'public/ held more than the empty runtime directory mid-build');
        $this->assertSame(['runtime'], InstallCommandTest::entriesUnder("{$this->root}/public"));
        $this->assertSame([], InstallCommandTest::entriesUnder($this->stagingRoot()));
        $this->assertFileDoesNotExist($this->record());
    }

    #[Test]
    public function the_filesystem_check_tells_devices_apart(): void
    {
        $this->assertTrue(Filesystems::same(sys_get_temp_dir(), sys_get_temp_dir()));
        $this->assertFalse(Filesystems::same(sys_get_temp_dir(), '/dev'));
        $this->assertFalse(Filesystems::same(sys_get_temp_dir(), '/no/such/dir'));
    }

    #[Test]
    public function publishing_identical_contents_again_touches_nothing(): void
    {
        $builds = $this->builds();
        $id = $builds->publish($this->staged($builds, ['lit.js' => 'lit']))['build'];
        $backdated = time() - 3600;
        touch($this->record(), $backdated);
        touch("{$this->root}/public/runtime/{$id}/lit.js", $backdated);

        $result = $builds->publish($this->staged($builds, ['lit.js' => 'lit']));
        clearstatcache();

        $this->assertSame(['build' => $id, 'published' => false, 'activated' => false], $result);
        $this->assertSame($backdated, filemtime($this->record()));
        $this->assertSame($backdated, filemtime("{$this->root}/public/runtime/{$id}/lit.js"));
        $this->assertSame([], InstallCommandTest::entriesUnder($this->stagingRoot()));
    }

    #[Test]
    public function an_existing_build_directory_with_other_contents_is_never_replaced(): void
    {
        $builds = $this->builds();
        $staging = $this->staged($builds, ['lit.js' => 'lit']);
        $id = RuntimeBuilds::treeDigest($staging);
        File::ensureDirectoryExists("{$this->root}/public/runtime/{$id}");
        file_put_contents("{$this->root}/public/runtime/{$id}/lit.js", 'someone else');
        File::ensureDirectoryExists(dirname($this->record()));
        file_put_contents($this->record(), '{"build":"0000000000000000"}');

        try {
            $builds->publish($staging);
            $this->fail('publish replaced an existing build directory');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('MODULE-023', $e->getMessage());
        }

        $this->assertSame('someone else', file_get_contents("{$this->root}/public/runtime/{$id}/lit.js"));
        $this->assertSame('{"build":"0000000000000000"}', file_get_contents($this->record()));
    }

    #[Test]
    public function there_is_no_active_build_without_a_record(): void
    {
        $this->expectException(RuntimeNotBuilt::class);
        $this->builds()->active();
    }

    /** @return array<string, array{string}> */
    public static function badRecords(): array
    {
        return [
            'not json' => ['{build:'],
            'traversal' => ['{"build":"../../x"}'],
            'uppercase' => ['{"build":"FEEDFACECAFE0001"}'],
            '15 characters' => ['{"build":"feedfacecafe000"}'],
            'trailing newline' => ['{"build":"feedfacecafe0001\\n"}'],
            'not a string' => ['{"build":1234567890123456}'],
            'not an object' => ['"feedfacecafe0001"'],
            'absent directory' => ['{"build":"0123456789abcdef"}'],
        ];
    }

    #[Test]
    #[DataProvider('badRecords')]
    public function a_bad_record_is_not_an_active_build(string $record): void
    {
        File::ensureDirectoryExists("{$this->root}/public/runtime/feedfacecafe0001");
        File::ensureDirectoryExists(dirname($this->record()));
        file_put_contents($this->record(), $record);

        $this->expectException(RuntimeNotBuilt::class);
        $this->builds()->active();
    }

    #[Test]
    public function runtime_not_built_is_a_503_naming_the_command_and_no_path(): void
    {
        $response = (new RuntimeNotBuilt)->render();

        $this->assertSame(503, $response->getStatusCode());
        $this->assertStringStartsWith('text/plain', $response->headers->get('Content-Type'));
        $this->assertStringContainsString('php artisan grout:runtime', $response->getContent());
        $this->assertStringNotContainsString('/', str_replace('php artisan grout:runtime', '', $response->getContent()));
    }

    #[Test]
    public function a_host_asset_url_carries_its_digest_and_a_deploy_changes_it(): void
    {
        file_put_contents("{$this->root}/boot.js", 'export {};');
        file_put_contents("{$this->root}/adapter.js", 'export const a = 1;');
        $assets = new HostAsset($this->root, 'https://host.test/grout');

        $this->assertSame(
            'https://host.test/grout/boot.js?v='.substr(hash('sha256', 'export {};'), 0, 16),
            $assets->url('boot.js'),
        );
        $this->assertSame(
            'https://host.test/grout/adapter.js?v='.substr(hash('sha256', 'export const a = 1;'), 0, 16),
            $assets->url('adapter.js'),
        );

        file_put_contents("{$this->root}/boot.js", 'export {}; // deployed');
        $this->assertSame(
            'https://host.test/grout/boot.js?v='.substr(hash('sha256', 'export {}; // deployed'), 0, 16),
            (new HostAsset($this->root, 'https://host.test/grout'))->url('boot.js'),
        );
    }

    #[Test]
    public function a_host_asset_outside_the_closed_set_is_refused(): void
    {
        file_put_contents("{$this->root}/other.js", 'x');

        $this->expectException(InvalidArgumentException::class);
        (new HostAsset($this->root, 'https://host.test/grout'))->url('other.js');
    }

    #[Test]
    public function building_the_runtime_twice_gives_the_same_build_wherever_it_is_built(): void
    {
        $workspace = (string) config('grout.workspace');
        if ((new ExecutableFinder)->find('node') === null) {
            $this->markTestSkipped('node is not on PATH, so grout:runtime cannot run here.');
        }
        if (! is_file(config('grout.host_runtime').'/runtime.json')) {
            $this->markTestSkipped('No built @webnubs/host-runtime; run pnpm --filter @webnubs/host-runtime build.');
        }
        if (! is_dir("{$workspace}/node_modules")) {
            $this->markTestSkipped("The WebNubs workspace has no node_modules at \"{$workspace}\"; run pnpm install there.");
        }

        // Artisan::output() drains its buffer, so each run's output is read exactly once.
        $run = function (): string {
            $status = Artisan::call('grout:runtime');
            $output = Artisan::output();
            $this->assertSame(0, $status, $output);

            return $output;
        };

        $this->app->instance(RuntimeBuilds::class, $a = $this->builds('a'));
        $output = $run();
        preg_match('/runtime: build ([0-9a-f]{16}) published and active/', $output, $first);
        $this->assertNotEmpty($first, "first run did not publish: {$output}");
        $id = $first[1];

        $backdated = time() - 3600;
        touch($this->record('a'), $backdated);
        $this->assertStringContainsString("runtime: build {$id} unchanged", $run());
        clearstatcache();
        $this->assertSame($backdated, filemtime($this->record('a')));

        $this->app->instance(RuntimeBuilds::class, $this->builds('b'));
        $this->assertStringContainsString("runtime: build {$id} published and active", $run());

        $dir = "{$this->root}/a/public/runtime/{$id}";
        $files = array_keys(RuntimeManifest::fromFile("{$dir}/runtime.json")->files());
        $this->assertGreaterThanOrEqual(12, count($files));
        foreach ([...$files, 'grout-embed.js'] as $file) {
            $this->assertFileExists("{$dir}/{$file}");
        }
        $this->assertNotEmpty(glob("{$dir}/shared-*.js"));
        $this->assertSame([], InstallCommandTest::entriesUnder($this->stagingRoot('a')));

        // Statement-level imports and exports, and dynamic import() calls, skipping comment
        // lines: bundled JSDoc carries text such as `} from './types.js'` that is not an import.
        $imports = 0;
        foreach (glob("{$dir}/*.js") as $file) {
            foreach (explode("\n", file_get_contents($file)) as $line) {
                if (preg_match('#^\s*(\*|//|/\*)#', $line) === 1) {
                    continue;
                }
                preg_match_all('#^\s*(?:import|export)\b[^;]*?\bfrom\s*["\'](\.\.?/[^"\']+)["\']|\bimport\(\s*["\'](\.\.?/[^"\']+)["\']#', $line, $m);
                foreach (array_filter([...$m[1], ...$m[2]]) as $relative) {
                    $imports++;
                    $this->assertFileExists(dirname($file).'/'.$relative, basename($file)." imports {$relative}, which is not in the build");
                }
            }
        }
        $this->assertGreaterThan(0, $imports, 'no relative imports found; the scan is broken');
    }

    private function builds(string $at = ''): RuntimeBuilds
    {
        $base = rtrim("{$this->root}/{$at}", '/');

        return new RuntimeBuilds("{$base}/public", 'runtime', $this->record($at), $this->stagingRoot($at));
    }

    private function stagingRoot(string $at = ''): string
    {
        return rtrim("{$this->root}/{$at}", '/').'/storage/grout/runtime-incoming';
    }

    /**
     * Run $fn with environment variables a child process inherits, then restore them.
     *
     * @param  array<string, string>  $vars
     */
    private function withEnv(array $vars, callable $fn): mixed
    {
        $saved = [];
        foreach ($vars as $key => $value) {
            $saved[$key] = [getenv($key), $_ENV[$key] ?? null, $_SERVER[$key] ?? null];
            putenv("{$key}={$value}");
            $_ENV[$key] = $_SERVER[$key] = $value;
        }

        try {
            return $fn();
        } finally {
            foreach ($saved as $key => [$env, $e, $s]) {
                $env === false ? putenv($key) : putenv("{$key}={$env}");
                if ($e === null) {
                    unset($_ENV[$key]);
                } else {
                    $_ENV[$key] = $e;
                }
                if ($s === null) {
                    unset($_SERVER[$key]);
                } else {
                    $_SERVER[$key] = $s;
                }
            }
        }
    }

    private function record(string $at = ''): string
    {
        return rtrim("{$this->root}/{$at}", '/').'/storage/grout/runtime.json';
    }

    /** @param array<string, string> $files */
    private function staged(RuntimeBuilds $builds, array $files): string
    {
        $staging = $builds->newStagingDir();
        foreach ($files as $name => $bytes) {
            File::ensureDirectoryExists(dirname("{$staging}/{$name}"));
            file_put_contents("{$staging}/{$name}", $bytes);
        }

        return $staging;
    }

    /** @param array<string, string> $files */
    private function tree(string $name, array $files): string
    {
        $dir = "{$this->root}/trees/{$name}";
        foreach ($files as $file => $bytes) {
            File::ensureDirectoryExists(dirname("{$dir}/{$file}"));
            file_put_contents("{$dir}/{$file}", $bytes);
        }

        return $dir;
    }
}
