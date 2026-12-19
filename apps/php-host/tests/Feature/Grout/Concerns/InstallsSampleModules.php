<?php

namespace Tests\Feature\Grout\Concerns;

use WebNubs\Laravel\Registry\Installer;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * Install rows for every logical module path the demo seeds name.
 *
 * The integrities are fixtures derived from the path, not the real digests: a page test
 * asserts that the page emits WHAT THE INSTALL RECORD SAYS, so any well-formed record will do,
 * and a fixture keeps these tests independent of whatever `widgets/*\/dist` holds today. The
 * served path is derived exactly as the installer derives it, so ViewerConfiguration's
 * derived-path check accepts it.
 *
 * `config_version` mirrors the real install: each sample widget ships a form schema at
 * `configVersion` 1, and webnubs-estimate ships none (FORM-001 permits that), so its row stays null.
 * Every page test therefore runs with the MIGRATE-035 check armed.
 */
trait InstallsSampleModules
{
    /** @var array<string, string> logical path => title */
    private static array $samplePaths = [
        'widgets/webnubs-widget-container.js' => 'Container',
        'widgets/webnubs-widget-mcq.js' => 'Multiple choice question',
        'widgets/webnubs-widget-flashcard.js' => 'Flashcards',
        'widgets/webnubs-widget-ordering.js' => 'Ordering',
        'widgets/webnubs-widget-rating.js' => 'Rating',
        'widgets/webnubs-widget-short-answer.js' => 'Short answer',
        'widgets/webnubs-estimate.js' => 'webnubs-estimate.js',
    ];

    /** @return array<string, InstalledModule> keyed by logical path */
    protected function installSampleModules(): array
    {
        $rows = [];

        foreach (self::$samplePaths as $path => $title) {
            $hex = hash('sha256', 'fixture:'.$path);

            $rows[$path] = InstalledModule::create([
                'path' => $path,
                'name' => 'test-'.basename($path, '.js'),
                'disk' => 'public',
                'externals' => [],
                'served_path' => Installer::servedPath($path, $hex),
                'integrity' => 'sha256-'.$hex,
                'title' => $title,
                // Each widget's form-schema revision: the stepper places its steps with slot fields since 2.
                'config_version' => match ($path) {
                    'widgets/webnubs-estimate.js' => null,
                    'widgets/webnubs-widget-container.js' => 2,
                    default => 1,
                },
            ]);
        }

        return $rows;
    }
}
