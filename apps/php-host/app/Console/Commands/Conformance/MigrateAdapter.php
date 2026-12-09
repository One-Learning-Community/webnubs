<?php

namespace App\Console\Commands\Conformance;

use App\Grout\Authoring\MigrationRunner;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use stdClass;

/**
 * The tier's `migrate` command (D-05): the author page's own open path, MigrationRunner.
 *
 * Request: {"ask": "run", "recordsModule": "data:text/javascript;…", "config": …,
 *           "declaredVersion": N, "targetVersion": N}
 * Answer:  {"outcome": "migrated", "config": …, "warnings": […]}, the warnings exactly as the
 *          runner returned them.
 *
 * A MigrationRunFailed (a records URL this host does not run, a records module the permission
 * model refused, node not answering) propagates to a non-zero exit: the tier reads that as the
 * runner not answering, never as a migration result.
 */
#[Signature('grout:conformance:migrate')]
#[Description('Conformance adapter: run migration records through the author page\'s open path')]
class MigrateAdapter extends AdapterCommand
{
    protected function answer(stdClass $request): array
    {
        if (($request->ask ?? null) !== 'run') {
            throw new MalformedRequest('"ask" must be "run".');
        }
        foreach (['recordsModule', 'config', 'declaredVersion', 'targetVersion'] as $member) {
            if (! property_exists($request, $member)) {
                throw new MalformedRequest("the request carries no \"{$member}\".");
            }
        }
        if ($request->recordsModule !== null && ! is_string($request->recordsModule)) {
            throw new MalformedRequest('"recordsModule" must be a URL string.');
        }

        $result = $this->laravel->make(MigrationRunner::class)
            ->run($request->recordsModule, $request->config, $request->declaredVersion, $request->targetVersion);

        return ['outcome' => 'migrated', 'config' => $result['config'], 'warnings' => $result['warnings']];
    }
}
