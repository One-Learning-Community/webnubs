<?php

namespace Tests\Support;

use Illuminate\Support\Facades\File;

/**
 * A runtime and a player to install, written once per process under the system temp directory.
 *
 * The runtime has the specifiers, viewer, substrates and optional sets of `tests/fixtures/runtime.json`
 * (RuntimeFixtureTest checks that file still maps what @webnubs/host-runtime maps); the
 * player has `@webnubs/player`'s shape. Every file is a one-line module, and every digest here is
 * computed in PHP over the bytes written, apart from the code under test: a page test asserts that
 * the page emits what the install record says, so well-formed bytes are all it needs.
 */
final class PrebuiltFixtures
{
    private static ?string $root = null;

    /** The tree digest, as host-runtime's README defines it. @param array<string, string> $files */
    public static function digestOf(array $files): string
    {
        $paths = array_keys($files);
        usort($paths, strcmp(...));
        $input = '';
        foreach ($paths as $path) {
            $input .= $path."\0".strlen($files[$path])."\0".$files[$path];
        }

        return substr(hash('sha256', $input), 0, 16);
    }

    public static function runtimeDir(): string
    {
        $fixture = json_decode((string) file_get_contents(__DIR__.'/../fixtures/runtime.json'), true, flags: JSON_THROW_ON_ERROR);

        return self::write('runtime', 'runtime.json', array_keys($fixture['files']), [
            'package' => $fixture['package'],
            'version' => $fixture['version'],
            'imports' => $fixture['imports'],
            'viewer' => $fixture['viewer'],
            'substrates' => $fixture['substrates'],
            'optional' => $fixture['optional'],
        ]);
    }

    public static function playerDir(): string
    {
        return self::write('player', 'player.json', ['adapter.js', 'boot.js', 'frame-boot.js', 'grout-embed.js', 'port-adapter.js'], [
            'dataFormat' => 1,
            'boot' => 'boot.js',
            'frameBoot' => 'frame-boot.js',
            'imports' => [
                '@webnubs/player/adapter' => 'adapter.js',
                '@webnubs/player/port-adapter' => 'port-adapter.js',
                '@webnubs/player/embed' => 'grout-embed.js',
            ],
            'externals' => ['@webnubs/viewer', '@webnubs/widget-base'],
        ]);
    }

    /**
     * @param  list<string>  $names
     * @param  array<string, mixed>  $manifest
     */
    private static function write(string $kind, string $manifestFile, array $names, array $manifest): string
    {
        self::$root ??= sys_get_temp_dir().'/grout-host-prebuilt-'.bin2hex(random_bytes(4));
        register_shutdown_function(fn () => File::deleteDirectory(self::$root ?? ''));

        $dir = self::$root."/{$kind}";
        if (is_file("{$dir}/{$manifestFile}")) {
            return $dir;
        }

        File::ensureDirectoryExists($dir);
        $files = $listed = [];
        foreach ($names as $name) {
            $files[$name] = "export const file = '{$name}';\n";
            file_put_contents("{$dir}/{$name}", $files[$name]);
            $listed[$name] = 'sha384-'.base64_encode(hash('sha384', $files[$name], true));
        }
        file_put_contents("{$dir}/{$manifestFile}", json_encode(
            ['format' => 1, ...$manifest, 'files' => $listed, 'build' => self::digestOf($files)],
            JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT,
        ));

        return $dir;
    }
}
