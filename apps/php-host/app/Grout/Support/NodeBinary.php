<?php

namespace App\Grout\Support;

use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use JsonException;
use RuntimeException;
use Throwable;

/**
 * Which node binary the author page's save runs its server-side check with, at request time.
 *
 * A web server's PATH is often not a shell's. Herd's PHP-FPM, for one, has no nvm on it, so a
 * bare `node` there is "not found" and every save fails closed. The build commands
 * (`grout:runtime`, `grout:studio`) run from a shell where node IS on PATH, so each records the
 * absolute path of the node that ran it in `storage/app/grout/node.json`:
 * `{"binary": "<realpath>", "version": "<process.version>"}`. The host then configures itself.
 *
 * resolve() chooses, in order:
 *  1. GROUT_NODE (config `grout.node`), when set and not empty;
 *  2. the recorded binary, when the record parses and names an executable file;
 *  3. `node` on PATH.
 * It returns the choice together with WHY, so a check that cannot start node names both.
 */
final readonly class NodeBinary
{
    public function __construct(
        private string $recordFile,
        private ?string $environment,
        private string $pathName = 'node',
    ) {}

    /** @return array{binary: string, reason: string} */
    public function resolve(): array
    {
        if ($this->environment !== null && $this->environment !== '') {
            return ['binary' => $this->environment, 'reason' => 'GROUT_NODE is set'];
        }

        $recorded = $this->recorded();
        if ($recorded !== null && is_file($recorded) && is_executable($recorded)) {
            return ['binary' => $recorded, 'reason' => 'GROUT_NODE is unset; recorded in node.json by the last build command'];
        }

        $skipped = match (true) {
            $recorded !== null => "the recorded binary \"{$recorded}\" in node.json no longer exists or is not executable",
            is_file($this->recordFile) => 'node.json is not a valid record',
            default => 'there is no node.json (run `php artisan grout:studio` or `grout:runtime`)',
        };

        return [
            'binary' => $this->pathName,
            'reason' => "GROUT_NODE is unset and {$skipped}, so \"{$this->pathName}\" is looked up on the web server's PATH",
        ];
    }

    /**
     * Record $binary (made absolute and real) and $version. Temp file and rename; nothing is
     * touched, and false is returned, when the record already says exactly this.
     *
     * @throws RuntimeException
     */
    public function record(string $binary, string $version): bool
    {
        $real = realpath($binary);
        if ($real === false || ! is_executable($real)) {
            throw new RuntimeException("\"{$binary}\" is not an executable file, so it was not recorded.");
        }

        $content = json_encode(['binary' => $real, 'version' => $version], JSON_UNESCAPED_SLASHES);
        if (is_file($this->recordFile) && @file_get_contents($this->recordFile) === $content) {
            return false;
        }

        File::ensureDirectoryExists(dirname($this->recordFile));
        $temp = $this->recordFile.'.'.bin2hex(random_bytes(6)).'.tmp';
        if (@file_put_contents($temp, $content) !== strlen($content) || ! @rename($temp, $this->recordFile)) {
            @unlink($temp);
            throw new RuntimeException('Could not write the node record.');
        }

        return true;
    }

    /**
     * Ask the `node` on this process's PATH (the one the build commands just ran) where it is
     * and which version it is, and record that. Null when it cannot be asked; a build is never
     * failed over the record.
     */
    public function recordFromPath(): ?string
    {
        try {
            $result = Process::timeout(30)->run([
                $this->pathName, '-e', 'process.stdout.write(JSON.stringify({binary: process.execPath, version: process.version}))',
            ]);
            if (! $result->successful()) {
                return null;
            }
            $probe = json_decode($result->output(), true, 4, JSON_THROW_ON_ERROR);
            if (! is_array($probe) || ! is_string($probe['binary'] ?? null) || ! is_string($probe['version'] ?? null)) {
                return null;
            }
            $this->record($probe['binary'], $probe['version']);

            return (string) realpath($probe['binary']);
        } catch (Throwable) {
            return null;
        }
    }

    private function recorded(): ?string
    {
        $raw = is_file($this->recordFile) ? @file_get_contents($this->recordFile) : false;
        if ($raw === false) {
            return null;
        }

        try {
            $record = json_decode($raw, true, 4, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            return null;
        }

        $binary = is_array($record) ? ($record['binary'] ?? null) : null;

        return is_string($binary) && str_starts_with($binary, '/') ? $binary : null;
    }
}
