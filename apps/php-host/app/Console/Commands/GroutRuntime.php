<?php

namespace App\Console\Commands;

use App\Grout\Runtime\RuntimeBuilds;
use App\Grout\Support\NodeBinary;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use RuntimeException;

#[Signature('grout:runtime')]
#[Description('Build the host-provided runtime modules and the viewer, and publish them as an immutable build')]
class GroutRuntime extends Command
{
    /**
     * Run once, on a machine with Node. The output is static files PHP serves
     * forever; nothing here runs at request time.
     *
     * Node writes into a staging directory under storage/, never under public/, so a partial
     * build is never fetchable by URL. RuntimeBuilds then names the whole set by its
     * content digest, moves it to runtime/<build>/ and records that build as active. Identical
     * sources give the identical build, so a rebuild publishes nothing and rewrites nothing.
     * A failed build leaves the record alone, so the page keeps its previous build.
     */
    public function handle(RuntimeBuilds $builds): int
    {
        $workspace = (string) config('grout.workspace');

        if (! is_file("{$workspace}/pnpm-workspace.yaml")) {
            $this->error("No WebNubs workspace at \"{$workspace}\". Set GROUT_WORKSPACE.");

            return self::FAILURE;
        }

        try {
            $staging = $builds->newStagingDir();
        } catch (RuntimeException $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        // Run from the workspace root: Rolldown writes source-path comments relative to the
        // working directory, and the output should not depend on where this app lives.
        $result = Process::path($workspace)
            ->forever()
            ->env([
                'GROUT_WORKSPACE' => $workspace,
                'GROUT_OUT' => $staging,
                'GROUT_RUNTIME_MODULES' => json_encode(config('grout.runtime_modules')),
            ])
            ->run(['node', base_path('scripts/build-runtime.mjs')], fn (string $type, string $output) => $this->output->write($output));

        if (! $result->successful()) {
            File::deleteDirectory($staging);
            $this->error('The runtime build failed; the active build is unchanged.');

            return self::FAILURE;
        }

        try {
            ['build' => $build, 'published' => $published, 'activated' => $activated] = $builds->publish($staging);
        } catch (RuntimeException $e) {
            File::deleteDirectory($staging);
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        // The node that just ran, recorded for the author page's request-time check, whose web
        // server may have no node on its PATH (NodeBinary). Never fails the build.
        $node = app(NodeBinary::class)->recordFromPath();
        $this->line($node === null
            ? 'runtime: could not record the node binary; the author page will look for node on its PATH'
            : 'runtime: node '.$node);

        $this->line(match (true) {
            $published => "runtime: build {$build} published and active",
            $activated => "runtime: build {$build} already published; now active",
            default => "runtime: build {$build} unchanged",
        });

        return self::SUCCESS;
    }
}
