<?php

namespace App\Grout\Runtime;

use Illuminate\Support\Facades\File;
use JsonException;
use RuntimeException;
use WebNubs\Laravel\Support\Filesystems;

/**
 * A build as an immutable, content-addressed directory (MODULE-023's pinned immutable URL), as the
 * author page's studio build is published. The runtime and the player are webnubs/laravel's
 * PrebuiltSet, which places them the same way.
 *
 * `grout:studio` builds into newStagingDir(), which is OUTSIDE the web root, so a build in
 * progress or a failed one is never fetchable by URL. publish() names the whole output set by
 * its tree digest and moves it to `<publicRoot>/<runtimeDir>/<build>/` with one `rename()`,
 * then records that build as active in the runtime record (`{"build":"<build>"}`). The rename
 * is atomic only within one filesystem, so staging and public must share one, and a staging
 * directory on another device is refused rather than copied. The author page reads the record
 * through active(). One directory per build keeps the chunks' relative imports working, and
 * no build directory is ever replaced: a URL under it names the same bytes for its lifetime.
 */
final class RuntimeBuilds
{
    private const BUILD_ID = '/^[0-9a-f]{16}$/D';

    public function __construct(
        private readonly string $publicRoot,
        private readonly string $runtimeDir,
        private readonly string $recordFile,
        private readonly string $stagingRoot,
    ) {}

    public function runtimeDir(): string
    {
        return $this->runtimeDir;
    }

    /**
     * The first 16 hex of one sha256 over the whole set. For each regular file, in `strcmp`
     * order of its `/`-separated path relative to $dir, the hash is fed:
     *
     *     <relative path> NUL <decimal byte length> NUL <bytes>
     *
     * The framing makes the input unambiguous: the length says where each file's bytes end,
     * and a path cannot contain NUL, so no two different sets can concatenate to the same
     * input. A symlink, or anything that is not a regular file or directory, is refused.
     *
     * @webnubs/host-runtime names its dist/ the same way, leaving runtime.json out.
     *
     * @param  list<string>  $exclude  relative paths left out of the digest
     *
     * @throws RuntimeException
     */
    public static function treeDigest(string $dir, array $exclude = []): string
    {
        $files = array_values(array_diff(self::filesUnder(rtrim($dir, '/'), ''), $exclude));
        usort($files, strcmp(...));

        $hash = hash_init('sha256');
        foreach ($files as $relative) {
            $absolute = rtrim($dir, '/')."/{$relative}";
            $size = filesize($absolute);
            if ($size === false) {
                throw new RuntimeException("Could not read the size of \"{$relative}\" in the runtime build.");
            }
            hash_update($hash, "{$relative}\0{$size}\0");
            if (! hash_update_file($hash, $absolute)) {
                throw new RuntimeException("Could not read \"{$relative}\" in the runtime build.");
            }
        }

        return substr(hash_final($hash), 0, 16);
    }

    /**
     * A new, empty staging directory under the staging root (storage/, never public/). The name
     * is random, so two runs cannot share one; the build output does not depend on where it is
     * written (ImmutableAssetsTest builds in two places and gets one id).
     *
     * @throws RuntimeException staging and the runtime directory are on different filesystems
     */
    public function newStagingDir(): string
    {
        File::ensureDirectoryExists($this->stagingRoot);
        File::ensureDirectoryExists("{$this->publicRoot}/{$this->runtimeDir}");
        $this->assertSameFilesystem();

        $dir = "{$this->stagingRoot}/".bin2hex(random_bytes(8));
        if (! @mkdir($dir, 0o755)) {
            throw new RuntimeException('Could not create a staging directory for the runtime build.');
        }

        return $dir;
    }

    /**
     * @return array{build: string, published: bool, activated: bool}
     *
     * @throws RuntimeException the staging set is empty, or an existing build directory with
     *                          other contents holds the name; neither it nor the record is touched
     */
    public function publish(string $staging): array
    {
        if (self::filesUnder($staging, '') === []) {
            throw new RuntimeException('The runtime build produced no files; nothing was published.');
        }

        $build = self::treeDigest($staging);
        $target = $this->buildDir($build);

        if (is_link($target) || file_exists($target)) {
            if (! $this->holds($target, $build)) {
                throw new RuntimeException(
                    "Refusing to replace the existing build directory \"{$this->runtimeDir}/{$build}\": its contents "
                    .'do not hash to its name, and a pinned immutable URL never changes (MODULE-023). Nothing was published.'
                );
            }
            File::deleteDirectory($staging);
            $published = false;
        } else {
            File::ensureDirectoryExists(dirname($target));
            $this->assertSameFilesystem($staging);
            if (! @rename($staging, $target)) {
                throw new RuntimeException("Could not move the runtime build into \"{$this->runtimeDir}/{$build}\".");
            }
            $published = true;
        }

        return ['build' => $build, 'published' => $published, 'activated' => $this->record($build)];
    }

    /**
     * The active build id, validated: it flows into a URL and a directory name.
     *
     * @throws RuntimeNotBuilt
     */
    public function active(): string
    {
        $raw = is_file($this->recordFile) ? @file_get_contents($this->recordFile) : false;
        if ($raw === false) {
            throw new RuntimeNotBuilt('no runtime record');
        }

        try {
            $record = json_decode($raw, true, 4, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            throw new RuntimeNotBuilt('runtime record is not JSON');
        }

        $build = is_array($record) ? ($record['build'] ?? null) : null;
        if (! is_string($build) || preg_match(self::BUILD_ID, $build) !== 1) {
            throw new RuntimeNotBuilt('runtime record names no valid build');
        }

        if (is_link($this->buildDir($build)) || ! is_dir($this->buildDir($build))) {
            throw new RuntimeNotBuilt('the recorded build directory is absent');
        }

        return $build;
    }

    /** @throws RuntimeException */
    private function assertSameFilesystem(?string $staging = null): void
    {
        $runtime = "{$this->publicRoot}/{$this->runtimeDir}";
        if (! Filesystems::same($staging ?? $this->stagingRoot, $runtime)) {
            throw new RuntimeException(
                'The runtime staging directory and the public runtime directory are on different filesystems, '
                .'so a build cannot be published by one atomic rename. Put storage/ and public/ on one filesystem. '
                .'Nothing was published.'
            );
        }
    }

    /** A file of the active build, on disk: what its runtime URL serves. */
    public function activeFile(string $name): string
    {
        return $this->fileOf($this->active(), $name);
    }

    /** A file of a given build, on disk. */
    public function fileOf(string $build, string $name): string
    {
        return $this->buildDir($build).'/'.$name;
    }

    /**
     * The module files at the top of a build: the mapped entries and the shared chunks they import
     * by relative URL, which import-map integrity covers only if each has its own key.
     *
     * @return list<string>
     */
    public function moduleFilesOf(string $build): array
    {
        $files = glob($this->buildDir($build).'/*.js') ?: [];
        sort($files);

        return array_map('basename', $files);
    }

    private function buildDir(string $build): string
    {
        return "{$this->publicRoot}/{$this->runtimeDir}/{$build}";
    }

    private function holds(string $dir, string $build): bool
    {
        if (is_link($dir) || ! is_dir($dir)) {
            return false;
        }

        try {
            return self::treeDigest($dir) === $build;
        } catch (RuntimeException) {
            return false;
        }
    }

    /** Make $build the active one. Touches nothing, and returns false, when it already is. */
    private function record(string $build): bool
    {
        $content = json_encode(['build' => $build]);
        if (is_file($this->recordFile) && @file_get_contents($this->recordFile) === $content) {
            return false;
        }

        File::ensureDirectoryExists(dirname($this->recordFile));
        $temp = $this->recordFile.'.'.bin2hex(random_bytes(6)).'.tmp';
        if (@file_put_contents($temp, $content) !== strlen($content) || ! @rename($temp, $this->recordFile)) {
            @unlink($temp);
            throw new RuntimeException('Could not write the runtime record.');
        }

        return true;
    }

    /**
     * @return list<string> relative paths of the regular files under $dir
     *
     * @throws RuntimeException on a symlink or anything that is not a file or directory
     */
    private static function filesUnder(string $dir, string $prefix): array
    {
        $entries = @scandir($dir);
        if ($entries === false) {
            throw new RuntimeException('Could not read a directory of the runtime build.');
        }

        $files = [];
        foreach ($entries as $entry) {
            if ($entry === '.' || $entry === '..') {
                continue;
            }
            $path = "{$dir}/{$entry}";
            $relative = $prefix === '' ? $entry : "{$prefix}/{$entry}";

            if (is_link($path)) {
                throw new RuntimeException("\"{$relative}\" in the runtime build is a symlink; a build is regular files only.");
            } elseif (is_dir($path)) {
                array_push($files, ...self::filesUnder($path, $relative));
            } elseif (is_file($path)) {
                $files[] = $relative;
            } else {
                throw new RuntimeException("\"{$relative}\" in the runtime build is not a regular file.");
            }
        }

        return $files;
    }
}
