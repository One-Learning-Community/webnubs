<?php

namespace App\Grout\Authoring;

use Illuminate\Process\Exceptions\ProcessTimedOutException;
use Illuminate\Support\Facades\Process;
use JsonException;
use stdClass;

/**
 * The author page's open path, run with node: `openEntry` from resources/studio/open.js over the
 * records `recordsFrom` (resources/studio/records.js) takes from a migrations entry, once the
 * reference studio's `resolveBundle` has accepted them as the page requires, through
 * `scripts/run-migrations.mjs`. The same @webnubs/migrate runner the page runs, resolved the way
 * the page is built, so a server-side open is the page's open (MIGRATE-013..032).
 *
 * This class transports and checks shape; it decides nothing. It is shaped like ContentCheck:
 * argv is an array (no shell), the paths come from config and the workspace, the payload travels
 * only on stdin, and anything but a `{config, warnings}` answer is a MigrationRunFailed.
 *
 * RECORDS ARE CODE, AND THEY RUN OVER AUTHOR CONTENT, so this is stricter than ContentCheck:
 *  - only a `data:text/javascript` records URL is run, and anything else is refused BEFORE node
 *    starts, so no network or file URL is ever imported;
 *  - node runs under its permission model: reads are allowed on exactly the script,
 *    resources/studio, apps/studio-harness (where the studio's bare specifiers resolve) and
 *    packages/migrate (where @webnubs/migrate's symlink lands). Never the workspace root and
 *    never apps/php-host as a whole, so `.env` and the database are unreadable. There is no
 *    write, child-process, worker or addon grant, so a records module that tries any of them
 *    fails with ERR_ACCESS_DENIED and nothing is migrated.
 * Node's permission model does not restrict the network. That residual is accepted: nothing
 * sensitive is readable, and the author page runs the same records in a browser.
 */
final readonly class MigrationRunner
{
    private const DATA_JAVASCRIPT = '#^data:text/javascript[;,]#';

    public function __construct(
        private string $script,
        private string $studioDir,
        private string $workspace,
        private int $timeoutSeconds = 30,
        private string $node = 'node',
        /** Why this binary was chosen (NodeBinary::resolve), for the refusal when it cannot run. */
        private string $nodeReason = 'the default',
    ) {}

    /**
     * @param  ?string  $recordsUrl  the migrations entry, a `data:text/javascript` URL; null is an empty chain, as loadInputs treats no entry
     * @param  mixed  $config  the entry's config, decoded in object mode
     * @param  mixed  $declared  the entry's configVersion (MIGRATE-013)
     * @param  mixed  $target  the installed form schema's configVersion (MIGRATE-014)
     * @return array{config: mixed, warnings: list<stdClass>} exactly what openEntry returned
     *
     * @throws MigrationRunFailed
     */
    public function run(?string $recordsUrl, mixed $config, mixed $declared, mixed $target): array
    {
        if ($recordsUrl !== null && preg_match(self::DATA_JAVASCRIPT, $recordsUrl) !== 1) {
            throw new MigrationRunFailed(
                'The records module is not a data:text/javascript URL, so it was not run. This host runs migration '
                .'records only from bytes carried in the request, and never imports a network or file URL.'
            );
        }

        $root = rtrim($this->workspace, '/');
        $harness = "{$root}/apps/studio-harness";
        $migrate = "{$root}/packages/migrate";
        foreach (["{$harness}/src/main.js", "{$migrate}/src/run.js"] as $module) {
            if (! is_file($module)) {
                throw self::failed("there is no {$module}. Run `pnpm install` in the workspace ({$this->workspace}).");
            }
        }

        try {
            $input = json_encode([
                'recordsModule' => $recordsUrl,
                'config' => $config,
                'declaredVersion' => $declared,
                'targetVersion' => $target,
            ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            throw self::failed("its input could not be encoded ({$e->getMessage()}).");
        }

        // Real paths: node resolves the entry point and every import to its real path, and a grant
        // on a path reached through a symlink (macOS's /var -> /private/var) grants nothing.
        [$script, $studio, $harness, $migrate] = array_map(
            fn (string $path) => realpath($path) ?: $path,
            [$this->script, rtrim($this->studioDir, '/'), $harness, $migrate],
        );

        $argv = [
            $this->node,
            '--permission',
            "--allow-fs-read={$script}",
            "--allow-fs-read={$studio}",
            "--allow-fs-read={$harness}",
            "--allow-fs-read={$migrate}",
            $script,
            $studio,
            "{$harness}/src/main.js",
        ];

        try {
            $result = Process::path($this->workspace)
                ->timeout($this->timeoutSeconds)
                ->input($input)
                ->run($argv);
        } catch (ProcessTimedOutException) {
            throw self::failed("node did not finish within {$this->timeoutSeconds} s.");
        }

        if (in_array($result->exitCode(), [126, 127], true)) {
            throw self::failed(
                "\"{$this->node}\" could not be run (chosen because {$this->nodeReason}). Run `php artisan grout:studio` "
                .'from a shell with node on PATH to record it, or set GROUT_NODE to node\'s absolute path (config grout.node).',
                $result->errorOutput(),
            );
        }

        if (! $result->successful()) {
            throw self::failed("node exited {$result->exitCode()}.", $result->errorOutput());
        }

        try {
            $decoded = json_decode($result->output(), false, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            throw self::failed("its output is not JSON ({$e->getMessage()}).", $result->errorOutput());
        }

        if (! $decoded instanceof stdClass || ! property_exists($decoded, 'config')
            || ! is_array($decoded->warnings ?? null) || ! array_is_list($decoded->warnings)
            || array_filter($decoded->warnings, fn (mixed $w) => ! $w instanceof stdClass) !== []) {
            throw self::failed('its output is not {config, warnings}.', $result->errorOutput());
        }

        return ['config' => $decoded->config, 'warnings' => $decoded->warnings];
    }

    private static function failed(string $why, string $stderr = ''): MigrationRunFailed
    {
        $tail = implode("\n", array_slice(preg_split('/\R/', rtrim($stderr)) ?: [], -20));

        return new MigrationRunFailed(
            "The migration runner could not run, so nothing was migrated: {$why}"
            .($tail === '' ? '' : "\nnode stderr (last 20 lines):\n{$tail}")
        );
    }
}
