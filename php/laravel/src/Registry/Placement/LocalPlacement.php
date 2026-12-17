<?php

namespace WebNubs\Laravel\Registry\Placement;

use WebNubs\Laravel\Registry\InstallRefused;
use WebNubs\Laravel\Support\Filesystems;

/**
 * Placement on a local disk. Bytes are written to a temp name in the staging directory, which is
 * OUTSIDE the web root, re-hashed, and only then hard-linked into place. A temp copy is never
 * fetchable by URL, and a hard link never replaces an existing name. A link cannot cross
 * filesystems, so a staging directory on another device is refused.
 */
final class LocalPlacement implements Placement
{
    private const NEVER_OVERWRITTEN = 'an immutable URL is never overwritten (ENVELOPE-015)';

    public function __construct(private readonly string $root, private readonly string $staging) {}

    /**
     * Put the bytes at $root/$path, without ever replacing an existing name.
     *
     * @param  array{files?: list<string>, dirs?: list<string>}  $created  what this call created is appended
     *
     * @throws InstallRefused
     */
    public function put(string $path, string $bytes, string $sha256, array &$created): void
    {
        $target = "{$this->root}/{$path}";
        $dir = dirname($target);

        if (file_exists($target) || is_link($target)) {
            $this->assertAlreadyHolds($target, $sha256, $path);

            return;
        }

        // Nothing appears under the root until the verified bytes are linked into place.
        $temp = $this->stageBytes($bytes, basename($path));

        try {
            // The bytes placed must be the bytes verified: close the gap between verify and copy.
            if (! hash_equals($sha256, (string) hash_file('sha256', $temp))) {
                throw new InstallRefused("The bytes copied for \"{$path}\" are not the bytes verified; nothing was placed.");
            }

            $missing = [];
            for ($d = $dir; ! is_dir($d) && $d !== dirname($d); $d = dirname($d)) {
                $missing[] = $d;
            }
            if ($missing !== [] && ! @mkdir($dir, 0o755, true) && ! is_dir($dir)) {
                throw new InstallRefused("Could not create the directory for \"{$path}\".");
            }
            foreach (array_reverse($missing) as $d) {
                $created['dirs'][] = $d;
            }

            if (! Filesystems::same($this->staging, $dir)) {
                throw new InstallRefused(
                    'The install staging directory and the directory it installs into are on different filesystems, and a '
                    ."hard link cannot cross them. Put the staging directory and the disk on one filesystem. \"{$path}\" was not placed."
                );
            }

            if (! @link($temp, $target)) {
                $reason = error_get_last()['message'] ?? 'unknown reason';
                clearstatcache(true, $target);
                if (file_exists($target) || is_link($target)) {
                    $this->assertAlreadyHolds($target, $sha256, $path, $reason);

                    return;
                }
                throw new InstallRefused("Could not place \"{$path}\": {$reason}");
            }

            $created['files'][] = $target;
        } finally {
            @unlink($temp);
        }
    }

    /** @param array{files?: list<string>, dirs?: list<string>} $created */
    public function remove(array $created): void
    {
        foreach ($created['files'] ?? [] as $file) {
            @unlink($file);
        }
        // Deepest first; rmdir only removes a directory that is left empty.
        foreach (array_reverse($created['dirs'] ?? []) as $dir) {
            @rmdir($dir);
        }
    }

    public function forget(string $path): void
    {
        if (in_array('..', explode('/', $path), true) || trim($path, '/') === '') {
            return;
        }

        $target = "{$this->root}/{$path}";
        if (! is_file($target) && ! is_link($target)) {
            return;
        }
        @unlink($target);

        // Up to, never including, the root; rmdir only removes a directory that is left empty.
        for ($dir = dirname($target); $dir !== $this->root && str_starts_with($dir, "{$this->root}/"); $dir = dirname($dir)) {
            if (! @rmdir($dir)) {
                break;
            }
        }
    }

    /**
     * Write verified bytes to a fresh temp name in the staging directory, outside the web root.
     *
     * @throws InstallRefused
     */
    private function stageBytes(string $bytes, string $filename): string
    {
        $temp = $this->stagingName($filename);
        if (@file_put_contents($temp, $bytes) !== strlen($bytes)) {
            @unlink($temp);
            throw new InstallRefused("Could not write \"{$filename}\" into the install staging directory.");
        }

        return $temp;
    }

    /** @throws InstallRefused */
    private function stagingName(string $filename): string
    {
        if (! is_dir($this->staging) && ! @mkdir($this->staging, 0o755, true) && ! is_dir($this->staging)) {
            throw new InstallRefused('Could not create the install staging directory.');
        }

        return "{$this->staging}/{$filename}.".bin2hex(random_bytes(6)).'.incoming';
    }

    /** @throws InstallRefused unless $target is a regular file holding exactly $sha256's bytes */
    private function assertAlreadyHolds(string $target, string $sha256, string $path, ?string $linkFailure = null): void
    {
        $why = $linkFailure === null ? '' : " (placing it failed: {$linkFailure})";

        if (is_link($target) || ! is_file($target)) {
            throw new InstallRefused("\"{$path}\" exists and is not a regular file; ".self::NEVER_OVERWRITTEN.$why.'.');
        }

        if (! hash_equals($sha256, (string) hash_file('sha256', $target))) {
            throw new InstallRefused("\"{$path}\" already holds different bytes; ".self::NEVER_OVERWRITTEN.$why.'.');
        }
    }

    /** A local folder is served by the web server, which names the type from the extension. */
    public function correctType(string $path): void {}
}
