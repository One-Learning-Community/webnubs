<?php

namespace WebNubs\Laravel\Console;

use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use WebNubs\Laravel\Registry\Models\InstalledModule;
use WebNubs\Laravel\Registry\Uninstaller;
use WebNubs\Laravel\Registry\UninstallRefused;

#[Signature('webnubs:uninstall
    {name : The widget name, as its descriptor gives it}
    {--integrity= : Remove only the version with this hash (hex or sha256-base64), keeping the others}
    {--force : Do not ask}')]
#[Description('Remove an installed widget, or one version of it, and the files nothing else uses. Content pinned to a removed version stops rendering.')]
class UninstallCommand extends Command
{
    public function handle(Uninstaller $uninstaller): int
    {
        $name = (string) $this->argument('name');
        $integrity = $this->option('integrity');

        if (! $this->option('force')) {
            if (! $this->input->isInteractive()) {
                $this->error('Nothing was removed: there is no one to ask. Pass --force to remove without asking.');

                return self::FAILURE;
            }

            $count = InstalledModule::where('name', $name)->count();
            $what = $integrity === null
                ? "{$name}, {$count} installed ".($count === 1 ? 'version' : 'versions')
                : "the version of {$name} with the hash {$integrity}";
            if (! $this->confirm("Remove {$what}?", false)) {
                $this->line('Nothing was removed.');

                return self::SUCCESS;
            }
        }

        try {
            $report = $integrity === null ? $uninstaller->widget($name) : $uninstaller->version($name, (string) $integrity);
        } catch (UninstallRefused $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        $this->info("Removed {$report->name}: {$report->versions} ".($report->versions === 1 ? 'version' : 'versions').", {$report->files} files deleted.");

        return self::SUCCESS;
    }
}
