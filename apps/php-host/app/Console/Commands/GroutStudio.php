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

#[Signature('grout:studio')]
#[Description('Build the author page (resources/studio) and publish it as an immutable build')]
class GroutStudio extends Command
{
    /**
     * Builds and publishes the author page's Vue entry as an immutable, content-addressed build
     * (D-01, D-02).
     *
     * Node builds resources/studio with the workspace's Vite and @vitejs/plugin-vue, run by path
     * (never through a package manager), into a staging directory under storage/. The second
     * RuntimeBuilds bound as `grout.studio.builds` names the output by its tree digest, moves it
     * to public/<public_path>/studio/<build>/ with one rename and records it in studio.json.
     * Identical sources give the identical build. A failed build leaves the record alone.
     */
    public function handle(): int
    {
        /** @var RuntimeBuilds $builds */
        $builds = app('grout.studio.builds');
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

        // From the workspace root, so nothing in the output depends on where this app lives.
        $result = Process::path($workspace)
            ->forever()
            ->env([
                'GROUT_WORKSPACE' => $workspace,
                'GROUT_OUT' => $staging,
                'GROUT_STUDIO_ENTRY' => base_path('resources/studio/main.js'),
            ])
            ->run(['node', base_path('scripts/build-studio.mjs')], fn (string $type, string $output) => $this->output->write($output));

        if (! $result->successful()) {
            File::deleteDirectory($staging);
            $this->error('The studio build failed; the active build is unchanged.');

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
            ? 'studio: could not record the node binary; the author page will look for node on its PATH'
            : 'studio: node '.$node);

        $this->line(match (true) {
            $published => "studio: build {$build} published and active",
            $activated => "studio: build {$build} already published; now active",
            default => "studio: build {$build} unchanged",
        });

        return self::SUCCESS;
    }
}
