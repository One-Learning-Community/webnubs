<?php

namespace WebNubs\Laravel\Registry\Placement;

use Illuminate\Contracts\Filesystem\Filesystem;
use Throwable;
use WebNubs\Laravel\Registry\InstallRefused;

/**
 * Placement on any Laravel disk (S3, R2, a memory disk). A disk has no hard links, so the guard
 * is read-then-write: a name that exists is compared and never replaced, a new name is written
 * and read back. Objects this call wrote are recorded in `$created['objects']` (full disk paths)
 * so remove() deletes those and nothing that was there before.
 */
final class DiskPlacement implements Placement
{
    private const NEVER_OVERWRITTEN = 'an immutable URL is never overwritten (ENVELOPE-015)';

    /**
     * The type each placed file is served with, by extension. A disk told nothing guesses from
     * the bytes: Flysystem sniffs with libmagic and trusts any answer more specific than
     * text/plain, and libmagic reads minified `import{...}from"lit";class ...` as Java. S3 then
     * served Lit as text/x-java and every module importing it failed the browser's strict
     * module type check. Naming the type keeps the bytes' looks out of it.
     */
    private const TYPES = [
        'js' => 'text/javascript',
        'mjs' => 'text/javascript',
        'json' => 'application/json',
        'map' => 'application/json',
        'css' => 'text/css',
        'md' => 'text/markdown',
        'svg' => 'image/svg+xml',
    ];

    private readonly string $prefix;

    public function __construct(private readonly Filesystem $disk, string $prefix)
    {
        $this->prefix = trim($prefix, '/');
    }

    /** @param array{objects?: list<string>} $created */
    public function put(string $path, string $bytes, string $sha256, array &$created): void
    {
        $full = $this->prefix === '' ? $path : "{$this->prefix}/{$path}";

        try {
            if ($this->disk->exists($full)) {
                $held = $this->disk->get($full);
                if (! is_string($held)) {
                    throw new InstallRefused("\"{$path}\" exists and could not be read back; ".self::NEVER_OVERWRITTEN.'.');
                }
                if (! hash_equals($sha256, hash('sha256', $held))) {
                    throw new InstallRefused("\"{$path}\" already holds different bytes; ".self::NEVER_OVERWRITTEN.'.');
                }

                return;
            }

            if (hash('sha256', $bytes) !== $sha256) {
                throw new InstallRefused("The bytes copied for \"{$path}\" are not the bytes verified; nothing was placed.");
            }

            $type = self::TYPES[strtolower(pathinfo($full, PATHINFO_EXTENSION))] ?? null;
            if ($this->disk->put($full, $bytes, $type === null ? [] : ['mimetype' => $type]) !== true) {
                throw new InstallRefused("Could not place \"{$path}\": the disk refused the write.");
            }
            $created['objects'][] = $full;

            $back = $this->disk->get($full);
            if (! is_string($back) || ! hash_equals($sha256, hash('sha256', $back))) {
                $this->remove(['objects' => [$full]]);
                array_pop($created['objects']);
                throw new InstallRefused("\"{$path}\" did not read back as the bytes written; it was removed.");
            }
        } catch (InstallRefused $e) {
            throw $e;
        } catch (Throwable $e) {
            throw new InstallRefused("Could not place \"{$path}\": {$e->getMessage()}", 0, $e);
        }
    }

    /** @param array{objects?: list<string>} $created */
    public function remove(array $created): void
    {
        foreach ($created['objects'] ?? [] as $object) {
            try {
                $this->disk->delete($object);
            } catch (Throwable) {
                // best effort: the rest are still removed
            }
        }
    }

    public function forget(string $path): void
    {
        if (in_array('..', explode('/', $path), true) || trim($path, '/') === '') {
            return;
        }

        try {
            $this->disk->delete($this->prefix === '' ? $path : "{$this->prefix}/{$path}");
        } catch (Throwable) {
            // best effort: an orphaned object is harmless
        }
    }
}
