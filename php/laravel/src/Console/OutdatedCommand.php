<?php

namespace WebNubs\Laravel\Console;

use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use WebNubs\Laravel\Registry\Remote\Outdated;
use WebNubs\Laravel\Registry\Remote\OutdatedWidget;

/**
 * Prints the installed widgets that have a newer version in their registry. It changes nothing.
 * Exit status is 1 when any registry could not be asked, so a script notices.
 */
#[Signature('webnubs:outdated')]
#[Description('List installed widgets that have a newer version in the registry they came from; installs nothing')]
class OutdatedCommand extends Command
{
    public function handle(Outdated $outdated): int
    {
        $report = $outdated->check();

        if ($report->available !== []) {
            $this->table(
                ['Widget', 'Package', 'Installed', 'Latest', 'Registry'],
                array_map(fn (OutdatedWidget $w) => [$w->widget, $w->package, $w->installed, $w->latest, $w->registry], $report->available),
            );
        } elseif ($report->failed === []) {
            $this->info('Every widget with an origin is up to date.');
        }

        foreach ($report->failed as $widget => $why) {
            $this->output->getErrorStyle()->error("{$widget}: {$why}");
        }

        return $report->failed === [] ? self::SUCCESS : self::FAILURE;
    }
}
