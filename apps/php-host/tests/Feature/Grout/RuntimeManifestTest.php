<?php

namespace Tests\Feature\Grout;

use App\Grout\Runtime\RuntimeBuilds;
use App\Grout\Runtime\RuntimeManifest;
use App\Grout\Viewer\ImportMap;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\File;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use RuntimeException;
use Symfony\Component\Process\ExecutableFinder;
use Tests\TestCase;

/**
 * runtime.json, from @webnubs/host-runtime: the one file grout-host reads to know what the
 * runtime it publishes holds. `grout:runtime` checks every byte against it before anything is
 * published, and fails closed.
 */
class RuntimeManifestTest extends TestCase
{
    private string $source;

    protected function setUp(): void
    {
        parent::setUp();

        // A small runtime in the package's shape: two mapped modules, a shared chunk, the viewer.
        $this->source = "{$this->runtimeRoot}/host-runtime-dist";
        File::ensureDirectoryExists($this->source);
        $files = [
            'lit.js' => "import './shared-a.js';\nexport const lit = 1;\n",
            'shared-a.js' => "export const a = 1;\n",
            'solid.js' => "export const solid = 1;\n",
            'viewer.js' => "export const viewer = 1;\n",
            'lit.js.map' => '{}',
        ];
        foreach ($files as $name => $bytes) {
            file_put_contents("{$this->source}/{$name}", $bytes);
        }
        $this->writeManifest([
            'imports' => ['lit' => 'lit.js', 'solid-js' => 'solid.js'],
            'viewer' => 'viewer.js',
            'files' => array_map(
                fn (string $name): string => self::sri("{$this->source}/{$name}"),
                ['lit.js' => 'lit.js', 'shared-a.js' => 'shared-a.js', 'solid.js' => 'solid.js', 'viewer.js' => 'viewer.js'],
            ),
        ]);
        $this->writeManifest(['build' => RuntimeBuilds::treeDigest($this->source, ['runtime.json'])]);
        config(['grout.host_runtime' => $this->source]);
    }

    #[Test]
    public function a_manifest_in_the_package_shape_parses(): void
    {
        $manifest = RuntimeManifest::fromFile("{$this->source}/runtime.json");

        $this->assertSame(['lit' => 'lit.js', 'solid-js' => 'solid.js'], $manifest->imports());
        $this->assertSame('viewer.js', $manifest->viewer());
        $this->assertSame(['lit.js', 'shared-a.js', 'solid.js', 'viewer.js'], array_keys($manifest->files()));
        $this->assertSame([['specifier' => 'lit', 'range' => '3.3.3', 'lowest' => '3.3.3', 'highest' => '3.3.3']], $manifest->substrates());
        $this->assertSame(['math.js'], $manifest->optionalFiles());
    }

    #[Test]
    public function a_manifest_of_a_format_it_does_not_know_is_refused(): void
    {
        $this->writeManifest(['format' => 2]);

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessageMatches('/format/');
        RuntimeManifest::fromFile("{$this->source}/runtime.json");
    }

    /** @return array<string, array{string}> */
    public static function namesThatAreNotPlainFileNames(): array
    {
        return ['climbs out' => ['../outside/p.js'], 'nested' => ['sub/x.js'], 'absolute' => ['/etc/x.js'], 'not js' => ['page.html']];
    }

    #[Test]
    #[DataProvider('namesThatAreNotPlainFileNames')]
    public function a_file_name_that_is_not_a_plain_module_name_is_refused(string $name): void
    {
        $this->writeManifest([
            'imports' => ['lit' => 'lit.js', 'solid-js' => $name],
            'files' => [...json_decode((string) file_get_contents("{$this->source}/runtime.json"), true)['files'], $name => 'sha384-x'],
        ]);

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessageMatches('/'.preg_quote($name, '/').'/');
        RuntimeManifest::fromFile("{$this->source}/runtime.json");
    }

    #[Test]
    public function verify_refuses_an_unlisted_file_of_any_kind_at_any_depth(): void
    {
        foreach (['evil.html' => '<script>1</script>', 'sub/x.js' => 'export {};'] as $name => $bytes) {
            File::ensureDirectoryExists(dirname("{$this->source}/{$name}"));
            file_put_contents("{$this->source}/{$name}", $bytes);
            try {
                RuntimeManifest::fromFile("{$this->source}/runtime.json")->verify($this->source);
                $this->fail("{$name} was accepted");
            } catch (RuntimeException $e) {
                $this->assertStringContainsString('build', $e->getMessage(), $name);
            }
            unlink("{$this->source}/{$name}");
        }
    }

    #[Test]
    public function verify_refuses_a_changed_source_map(): void
    {
        file_put_contents("{$this->source}/lit.js.map", '{"changed":true}');

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessageMatches('/build/');
        RuntimeManifest::fromFile("{$this->source}/runtime.json")->verify($this->source);
    }

    #[Test]
    public function the_tree_digest_agrees_with_the_package_over_nested_mixed_case_files(): void
    {
        // The same four files packages/host-runtime/test/manifest.test.js digests: one value, both languages.
        $dir = "{$this->runtimeRoot}/digest";
        foreach (['a.js' => 'alpha', 'b.js.map' => "beta\n", 'sub/c.js' => 'gamma', 'Z.js' => 'zeta'] as $name => $bytes) {
            File::ensureDirectoryExists(dirname("{$dir}/{$name}"));
            file_put_contents("{$dir}/{$name}", $bytes);
        }

        $this->assertSame('46e245a25a2cbb1e', RuntimeBuilds::treeDigest($dir));
        $this->assertSame(RuntimeBuilds::treeDigest($dir), RuntimeBuilds::treeDigest($dir.'/', []));
    }

    #[Test]
    public function a_manifest_missing_a_field_is_refused_naming_it(): void
    {
        $this->writeManifest(['files' => null]);

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessageMatches('/files/');
        RuntimeManifest::fromFile("{$this->source}/runtime.json");
    }

    #[Test]
    public function a_mapped_file_the_manifest_does_not_list_is_refused(): void
    {
        $this->writeManifest(['imports' => ['lit' => 'lit.js', 'solid-js' => 'nowhere.js']]);

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessageMatches('/nowhere\.js/');
        RuntimeManifest::fromFile("{$this->source}/runtime.json");
    }

    #[Test]
    public function verify_passes_on_the_bytes_it_describes(): void
    {
        RuntimeManifest::fromFile("{$this->source}/runtime.json")->verify($this->source);
        $this->addToAssertionCount(1);
    }

    #[Test]
    public function verify_refuses_a_changed_byte_naming_the_file(): void
    {
        file_put_contents("{$this->source}/shared-a.js", "export const a = 2;\n");

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessageMatches('/shared-a\.js/');
        RuntimeManifest::fromFile("{$this->source}/runtime.json")->verify($this->source);
    }

    #[Test]
    public function verify_refuses_a_listed_file_that_is_missing(): void
    {
        unlink("{$this->source}/solid.js");

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessageMatches('/solid\.js/');
        RuntimeManifest::fromFile("{$this->source}/runtime.json")->verify($this->source);
    }

    #[Test]
    public function verify_refuses_a_module_the_manifest_does_not_list(): void
    {
        file_put_contents("{$this->source}/extra.js", "export {};\n");

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessageMatches('/extra\.js/');
        RuntimeManifest::fromFile("{$this->source}/runtime.json")->verify($this->source);
    }

    #[Test]
    public function grout_runtime_refuses_a_tampered_runtime_and_keeps_the_active_build(): void
    {
        file_put_contents("{$this->source}/lit.js", "export const lit = 'swapped';\n");
        $before = app(RuntimeBuilds::class)->active();

        $status = Artisan::call('grout:runtime');

        $this->assertNotSame(0, $status);
        $this->assertStringContainsString('lit.js', Artisan::output());
        $this->assertSame($before, app(RuntimeBuilds::class)->active());
        $this->assertSame([self::RUNTIME_BUILD], array_map('basename', glob("{$this->runtimeRoot}/public/runtime/*")));
    }

    #[Test]
    public function grout_runtime_refuses_a_source_with_no_manifest_naming_the_build_command(): void
    {
        unlink("{$this->source}/runtime.json");

        $this->assertNotSame(0, Artisan::call('grout:runtime'));
        $this->assertStringContainsString('pnpm --filter @webnubs/host-runtime build', Artisan::output());
    }

    #[Test]
    public function grout_runtime_publishes_the_package_runtime_and_the_page_maps_it_with_integrity(): void
    {
        if ((new ExecutableFinder)->find('node') === null) {
            $this->markTestSkipped('node is not on PATH, so grout:runtime cannot build the frame embed here.');
        }

        $this->assertSame(0, Artisan::call('grout:runtime'), Artisan::output());
        $build = app(RuntimeBuilds::class)->active();
        $this->assertNotSame(self::RUNTIME_BUILD, $build);
        $this->assertFileExists(app(RuntimeBuilds::class)->fileOf($build, 'runtime.json'));
        $this->assertFileExists(app(RuntimeBuilds::class)->fileOf($build, 'grout-embed.js'));

        $map = app(ImportMap::class)->toArray();
        $base = asset("grout/runtime/{$build}");
        $this->assertSame("{$base}/lit.js", $map['imports']['lit']);
        $this->assertSame("{$base}/solid.js", $map['imports']['solid-js']);
        $this->assertSame("{$base}/viewer.js", $map['imports']['@webnubs/viewer']);
        foreach (['lit.js', 'shared-a.js', 'solid.js', 'viewer.js'] as $file) {
            $this->assertSame(self::sri("{$this->source}/{$file}"), $map['integrity']["{$base}/{$file}"], $file);
        }
    }

    #[Test]
    public function the_fixture_maps_what_the_package_maps(): void
    {
        $real = config('grout.workspace').'/packages/host-runtime/dist/runtime.json';
        if (! is_file($real)) {
            $this->markTestSkipped("No built @webnubs/host-runtime at {$real}; run pnpm --filter @webnubs/host-runtime build.");
        }
        $fixture = RuntimeManifest::fromFile(base_path('tests/fixtures/runtime.json'));
        $package = RuntimeManifest::fromFile($real);

        $this->assertSame($package->imports(), $fixture->imports());
        $this->assertSame($package->viewer(), $fixture->viewer());
        $this->assertSame($package->substrates(), $fixture->substrates());
        $this->assertSame($package->optionalFiles(), $fixture->optionalFiles());
    }

    /** @param array<string, mixed> $overrides */
    private function writeManifest(array $overrides): void
    {
        $path = "{$this->source}/runtime.json";
        $current = is_file($path) ? json_decode((string) file_get_contents($path), true) : [
            'format' => 1,
            'package' => '@webnubs/host-runtime',
            'version' => '0.0.0',
            'build' => '0000000000000000',
            'substrates' => [['specifier' => 'lit', 'range' => '3.3.3', 'lowest' => '3.3.3', 'highest' => '3.3.3']],
            'optional' => ['math' => ['imports' => ['@webnubs/markdown/math' => 'math.js']]],
        ];
        $manifest = array_filter([...$current, ...$overrides], fn ($value) => $value !== null);
        file_put_contents($path, json_encode($manifest, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
    }

    private static function sri(string $path): string
    {
        return 'sha384-'.base64_encode(hash_file('sha384', $path, true));
    }
}
