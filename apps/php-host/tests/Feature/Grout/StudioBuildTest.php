<?php

namespace Tests\Feature\Grout;

use App\Grout\Runtime\RuntimeBuilds;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\File;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Component\Process\ExecutableFinder;
use Tests\TestCase;

/**
 * D-04: `grout:studio` is deterministic, and its output is what the author page links and
 * nothing more. Everything is built under a per-test temp root, never under public/ or storage/.
 */
class StudioBuildTest extends TestCase
{
    private string $root;

    protected function setUp(): void
    {
        parent::setUp();

        $this->root = sys_get_temp_dir().'/grout-studio-'.bin2hex(random_bytes(4));
        File::ensureDirectoryExists($this->root);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->root);

        parent::tearDown();
    }

    #[Test]
    public function building_the_studio_twice_gives_the_same_build_wherever_it_is_built(): void
    {
        $workspace = (string) config('grout.workspace');
        if ((new ExecutableFinder)->find('node') === null) {
            $this->markTestSkipped('node is not on PATH, so grout:studio cannot run here.');
        }
        if (! is_dir("{$workspace}/node_modules")) {
            $this->markTestSkipped("The WebNubs workspace has no node_modules at \"{$workspace}\"; run pnpm install there.");
        }
        if (! is_dir("{$workspace}/apps/studio-harness/node_modules/vite")) {
            $this->markTestSkipped('apps/studio-harness has no vite installed; run pnpm install in the workspace.');
        }

        $run = function (): string {
            $status = Artisan::call('grout:studio');
            $output = Artisan::output();
            $this->assertSame(0, $status, $output);

            return $output;
        };

        $this->app->instance('grout.studio.builds', $this->builds('a'));
        config(['grout.node_record' => "{$this->root}/node.json"]);
        $output = $run();

        // The command records the node that ran it, for the request-time check (grout.node).
        $node = json_decode((string) file_get_contents("{$this->root}/node.json"), true);
        $this->assertSame(['binary', 'version'], array_keys($node));
        $this->assertTrue(is_executable($node['binary']));
        $this->assertStringContainsString('studio: node '.$node['binary'], $output);
        preg_match('/studio: build ([0-9a-f]{16}) published and active/', $output, $first);
        $this->assertNotEmpty($first, "first run did not publish: {$output}");
        $id = $first[1];

        $backdated = time() - 3600;
        touch($this->record('a'), $backdated);
        $this->assertStringContainsString("studio: build {$id} unchanged", $run());
        clearstatcache();
        $this->assertSame($backdated, filemtime($this->record('a')));

        $this->app->instance('grout.studio.builds', $this->builds('b'));
        $this->assertStringContainsString("studio: build {$id} published and active", $run());

        $dir = "{$this->root}/a/public/studio/{$id}";
        $this->assertFileExists("{$dir}/studio.js");
        $this->assertFileExists("{$dir}/studio.css");
        foreach (File::allFiles($dir) as $file) {
            $this->assertMatchesRegularExpression('/^(studio\.js|studio\.css|studio-[A-Za-z0-9_-]+\.js)$/', $file->getRelativePathname());
        }
        $this->assertSame([], InstallCommandTest::entriesUnder("{$this->root}/a/staging"));

        // Relative imports all resolve inside the build (the runtime test's scan).
        foreach (glob("{$dir}/*.js") as $file) {
            preg_match_all('#\b(?:from|import)\s*\(?\s*["\'](\.\.?/[^"\']+)["\']#', file_get_contents($file), $m);
            foreach ($m[1] as $relative) {
                $this->assertFileExists(dirname($file).'/'.$relative, basename($file)." imports {$relative}, which is not in the build");
            }
        }

        $js = implode("\n", array_map('file_get_contents', glob("{$dir}/*.js")));

        // The preview's viewer is the runtime's, through the import map: @webnubs/editor assembles
        // the specifier at run time so no bundler resolves it, that survives this build too, and
        // none of the viewer's own source was bundled. And no static import of it is left over.
        $this->assertMatchesRegularExpression('#\[\s*["\'`]@webnubs["\'`]\s*,\s*["\'`]viewer["\'`]\s*\]\s*\.join\(#', $js);
        $this->assertDoesNotMatchRegularExpression('#\bfrom\s*["\']@webnubs/viewer["\']#', $js);
        $this->assertStringNotContainsString('viewer-preview-no-adapter', $js);
        $this->assertStringContainsString('viewer-preview-no-adapter', (string) file_get_contents("{$workspace}/packages/viewer/src/index.js"));

        $this->assertStringNotContainsString('sourceMappingURL', $js);
        foreach (File::allFiles($dir) as $file) {
            $this->assertStringNotContainsString($workspace, $file->getContents(), $file->getRelativePathname().' names the workspace path');
        }
    }

    private function builds(string $at): RuntimeBuilds
    {
        return new RuntimeBuilds("{$this->root}/{$at}/public", 'studio', $this->record($at), "{$this->root}/{$at}/staging");
    }

    private function record(string $at): string
    {
        return "{$this->root}/{$at}/studio.json";
    }
}
