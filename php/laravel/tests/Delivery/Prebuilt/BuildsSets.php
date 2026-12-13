<?php

namespace Tests\Delivery\Prebuilt;

use Illuminate\Support\Facades\File;
use Tests\Registry\InstallsDistributions;
use Tests\Support\TarBuilder;
use WebNubs\Laravel\Delivery\Prebuilt\SetKind;
use WebNubs\Laravel\Integrity\HashAlgorithm;
use WebNubs\Laravel\Integrity\Integrity;

/**
 * Tiny runtime and player sets written to disk, with the digests computed here in PHP, apart from
 * the code under test. `$tag` changes the bytes, so two tags are two builds.
 */
trait BuildsSets
{
    use InstallsDistributions;

    /** The tree digest, as host-runtime's README defines it. */
    protected static function digestOf(array $files): string
    {
        $paths = array_keys($files);
        usort($paths, strcmp(...));
        $input = '';
        foreach ($paths as $path) {
            $input .= $path."\0".strlen($files[$path])."\0".$files[$path];
        }

        return substr(hash('sha256', $input), 0, 16);
    }

    /**
     * Write a set into a fresh folder and return it. `$manifest` members replace the defaults.
     *
     * @param  array<string, string>  $files  every file of the set except its manifest
     * @param  array<string, mixed>  $manifest
     */
    protected function writeSet(SetKind $kind, array $files, array $manifest): string
    {
        $dir = "{$this->base}/set-".bin2hex(random_bytes(4));
        $listed = [];
        foreach ($files as $name => $bytes) {
            File::ensureDirectoryExists(dirname("{$dir}/{$name}"));
            file_put_contents("{$dir}/{$name}", $bytes);
            if (str_ends_with($name, '.js')) {
                $listed[$name] = 'sha384-'.base64_encode(hash('sha384', $bytes, true));
            }
        }
        $document = ['format' => 1, ...$manifest, 'files' => $listed, 'build' => self::digestOf($files)];
        file_put_contents("{$dir}/{$kind->manifestFile()}", json_encode($document, JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT));

        return $dir;
    }

    /** @param array<string, string> $imports */
    protected function runtimeSet(string $tag = 'one', array $imports = ['lit' => 'lit.js', '@webnubs/widget-base' => 'base.js']): string
    {
        $files = [
            'viewer.js' => "export const viewer = '{$tag}';",
            'shared.js' => "export const shared = '{$tag}';",
            'viewer.js.map' => '{"version":3,"tag":"'.$tag.'"}',
        ];
        foreach (array_unique(array_values($imports)) as $file) {
            $files[$file] = "export const f = '{$file}{$tag}';";
        }

        return $this->writeSet(SetKind::Runtime, $files, [
            'imports' => $imports, 'viewer' => 'viewer.js', 'substrates' => [], 'optional' => [],
        ]);
    }

    /** @param list<string> $externals */
    protected function playerSet(string $tag = 'one', array $externals = ['@webnubs/viewer', '@webnubs/widget-base'], int $dataFormat = 1): string
    {
        $files = [];
        foreach (['boot.js', 'frame-boot.js', 'adapter.js', 'port-adapter.js', 'grout-embed.js'] as $file) {
            $files[$file] = "export const f = '{$file}{$tag}';";
        }
        $files['boot.js.map'] = '{"version":3}';

        return $this->writeSet(SetKind::Player, $files, [
            'dataFormat' => $dataFormat, 'boot' => 'boot.js', 'frameBoot' => 'frame-boot.js',
            'imports' => [
                '@webnubs/player/adapter' => 'adapter.js', '@webnubs/player/port-adapter' => 'port-adapter.js',
                '@webnubs/player/embed' => 'grout-embed.js',
            ],
            'externals' => $externals,
        ]);
    }

    /** The folder as a `pnpm pack` tarball: every file under `package/dist/`. @return array{string, string} bytes and integrity */
    protected function packSet(string $dir): array
    {
        $tar = TarBuilder::new()->dir('package/')->file('package/package.json', '{"name":"x","version":"1.0.0"}');
        $iterator = new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($dir, \FilesystemIterator::SKIP_DOTS));
        $paths = [];
        foreach ($iterator as $file) {
            $paths[] = substr($file->getPathname(), strlen($dir) + 1);
        }
        sort($paths);
        foreach ($paths as $path) {
            $tar->file("package/dist/{$path}", (string) file_get_contents("{$dir}/{$path}"));
        }
        $gz = $tar->gz();

        return [$gz, Integrity::ofBytes($gz, HashAlgorithm::Sha512)->toSri()];
    }

    protected function setUpSets(): void
    {
        $this->setUpDistributionRoots();
    }
}
