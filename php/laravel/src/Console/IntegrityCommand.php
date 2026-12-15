<?php

namespace WebNubs\Laravel\Console;

use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use WebNubs\Laravel\Integrity\HashAlgorithm;
use WebNubs\Laravel\Integrity\Integrity;

/**
 * Prints the integrity value of a file, in npm's own form, `sha512-<base64>`, on one line and
 * nothing else, so it composes: `--integrity="$(php artisan webnubs:integrity widget.tgz)"`.
 *
 * What the value is worth depends on where it came from. A publisher's value says the file you
 * are installing is the one they published. A value hashed from the file you already hold says only
 * that it has not changed since. This command is for the second case, and for checking the first.
 *
 * Errors go to the error stream, so a failed run leaves the command substitution empty.
 */
#[Signature('webnubs:integrity
    {file : A file to hash, such as a widget or runtime tarball made by `pnpm pack`}')]
#[Description('Print the integrity value (sha512-<base64>) of a file, for the --integrity option of the install commands')]
class IntegrityCommand extends Command
{
    public function handle(): int
    {
        $path = (string) $this->argument('file');

        // The same rule as installArchiveFile: a file is named by a plain path, never a stream wrapper.
        if (str_contains($path, '://') || str_contains($path, "\0")) {
            return $this->refuse('"'.$this->shown($path).'" is not a plain file path: a file is named by a path with no scheme.');
        }
        if (is_dir($path)) {
            return $this->refuse('"'.$this->shown($path).'" is a directory. Pass the tarball itself.');
        }
        if (! is_file($path)) {
            return $this->refuse('No file at "'.$this->shown($path).'".');
        }

        try {
            $this->line(Integrity::ofFile($path, HashAlgorithm::Sha512)->toSri());
        } catch (\RuntimeException $e) {
            return $this->refuse($e->getMessage());
        }

        return self::SUCCESS;
    }

    private function refuse(string $message): int
    {
        $this->output->getErrorStyle()->error($message);

        return self::FAILURE;
    }

    private function shown(string $path): string
    {
        return addcslashes(substr($path, 0, 200), "\0..\37");
    }
}
