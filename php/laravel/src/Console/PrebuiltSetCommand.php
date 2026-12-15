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

        $package = $this->option('from-package');
        if ($this->input->hasParameterOption('--tree') && in_array($this->option('tree'), [null, ''], true)) {
            return $this->refuse('--tree needs a value: the build id to pin. An empty pin would install without one.');
        }
        if ($package !== null && ($dir !== null || $archive !== null || $this->option('integrity') !== null)) {
            return $this->refuse('--from-package stands alone (with --tree). Drop the folder, --archive and --integrity.');
        }
        if ($package === null && $this->option('tree') !== null) {
            return $this->refuse('--tree pins a package; pass it with --from-package.');
        }
        if ($archive !== null && $dir !== null) {
            return $this->refuse('--archive stands alone with --integrity. Drop the folder.');
        }
        if ($package === null && $archive === null && $dir === null) {
            return $this->refuse("Pass the {$kind->value} folder (its dist/), --from-package=<the installed package folder>, or --archive=<file> with --integrity=<value>.");
        }
        if ($archive !== null && $this->option('integrity') === null) {
            return $this->refuse('Pass --integrity=<value>, the pin for the archive. Installing an archive nothing vouches for is not an option. Take it from whoever published the tarball; to print the value for a tarball you packed yourself, run `php artisan webnubs:integrity <file>`.');
        }
        if ($archive === null && $this->option('integrity') !== null) {
            return $this->refuse('--integrity pins a tarball; pass it with --archive.');
        }

        try {
            if ($package !== null) {
                $tree = $this->option('tree');
                $record = $sets->installPackage($kind, (string) $package, $tree === null ? null : (string) $tree);
            } elseif ($archive !== null) {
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
        }.($record->packageVersion === null ? '' : " (package version {$record->packageVersion})"));

        return self::SUCCESS;
    }

    private function refuse(string $message): int
    {
        $this->error($message);

        return self::FAILURE;
    }
}
