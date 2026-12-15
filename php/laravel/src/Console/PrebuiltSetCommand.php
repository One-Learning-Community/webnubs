<?php

namespace WebNubs\Laravel\Console;

use Illuminate\Console\Command;
use WebNubs\Laravel\Delivery\Prebuilt\PrebuiltSet;
use WebNubs\Laravel\Delivery\Prebuilt\SetKind;
use WebNubs\Laravel\Registry\InstallRefused;

/** The shared body of `webnubs:runtime` and `webnubs:player`: a folder, or a tarball with its pin. */
abstract class PrebuiltSetCommand extends Command
{
    abstract protected function kind(): SetKind;

    public function handle(PrebuiltSet $sets): int
    {
        $kind = $this->kind();
        $archive = $this->option('archive');
        $dir = $this->argument('dir');

        if ($archive !== null && $dir !== null) {
            return $this->refuse('--archive stands alone with --integrity. Drop the folder.');
        }
        if ($archive === null && $dir === null) {
            return $this->refuse("Pass the {$kind->value} folder (its dist/), or --archive=<file> with --integrity=<value>.");
        }
        if ($archive !== null && $this->option('integrity') === null) {
            return $this->refuse('Pass --integrity=<value>, the pin for the archive. Installing an archive nothing vouches for is not an option. Take it from whoever published the tarball; to print the value for a tarball you packed yourself, run `php artisan webnubs:integrity <file>`.');
        }
        if ($archive === null && $this->option('integrity') !== null) {
            return $this->refuse('--integrity pins a tarball; pass it with --archive.');
        }

        try {
            if ($archive !== null) {
                if (! is_file((string) $archive)) {
                    return $this->refuse("No file at \"{$archive}\".");
                }
                $record = $sets->installArchive($kind, (string) file_get_contents((string) $archive), (string) $this->option('integrity'));
            } else {
                if (! is_dir((string) $dir)) {
                    return $this->refuse("No directory at \"{$dir}\".");
                }
                $record = $sets->installFolder($kind, (string) $dir);
            }
        } catch (InstallRefused $e) {
            $this->error($e->getMessage());
            $this->line("Nothing changed; the active {$kind->value} is unchanged.");

            return self::FAILURE;
        }

        $this->line("{$kind->value}: build {$record->build} ".match ($record->outcome) {
            'installed' => 'installed and active',
            'activated' => 'already installed; now active',
            default => 'unchanged',
        });

        return self::SUCCESS;
    }

    private function refuse(string $message): int
    {
        $this->error($message);

        return self::FAILURE;
    }
}
