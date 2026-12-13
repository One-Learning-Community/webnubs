<?php

namespace App\Console\Commands;

use App\Grout\Runtime\RuntimeBuilds;
use App\Grout\Runtime\RuntimeManifest;
use App\Grout\Support\NodeBinary;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use RuntimeException;

#[Signature('grout:runtime')]
#[Description('Publish @webnubs/host-runtime\'s prebuilt runtime, checked against its runtime.json, as an immutable build')]
class GroutRuntime extends Command
{
    /**
     * The runtime arrives prebuilt (`grout.host_runtime`, @webnubs/host-runtime's dist/). It is
     * copied into staging and every file is checked against its runtime.json before anything is
     * published: a changed byte, a listed file that is missing, or a module it does not list
     * refuses the whole set, and the active build stays as it was. Node runs only to add
     * grout-embed.js. The output is static files PHP serves forever; nothing here runs at request
     * time.
     *
     * Staging is a directory under storage/, never under public/, so a partial
     * build is never fetchable by URL. RuntimeBuilds then names the whole set by its
     * content digest, moves it to runtime/<build>/ and records that build as active. Identical
     * sources give the identical build, so a rebuild publishes nothing and rewrites nothing.
     * A failed build leaves the record alone, so the page keeps its previous build.
     */
    public function handle(RuntimeBuilds $builds): int
    {
        $workspace = (string) config('grout.workspace');
        $source = (string) config('grout.host_runtime');
        if (! is_file("{$source}/runtime.json")) {
            $this->error("No runtime.json at \"{$source}\". Build it with `pnpm --filter @webnubs/host-runtime build`, or set GROUT_HOST_RUNTIME.");

            return self::FAILURE;
        }

        try {
            $staging = $builds->newStagingDir();
        } catch (RuntimeException $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        try {
            if (! File::copyDirectory($source, $staging)) {
                throw new RuntimeException("Could not copy the runtime from \"{$source}\".");
            }
            RuntimeManifest::fromFile("{$staging}/runtime.json")->verify($staging);
        } catch (RuntimeException $e) {
            File::deleteDirectory($staging);
            $this->error("The runtime was refused: {$e->getMessage()} Nothing was published; the active build is unchanged.");

            return self::FAILURE;
        }

        // Run from the workspace root: Rolldown writes source-path comments relative to the
        // working directory, and the output should not depend on where this app lives.
        $result = Process::path($workspace)
            ->forever()
            ->env([
                'GROUT_WORKSPACE' => $workspace,
                'GROUT_OUT' => $staging,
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
