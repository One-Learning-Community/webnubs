<?php

namespace App\Grout\Authoring;

use Illuminate\Process\Exceptions\ProcessTimedOutException;
use Illuminate\Support\Facades\Process;
use JsonException;

/**
 * The composition page's cross-entry check, run on the WHOLE resulting widget list before any
 * composition write (quick task 260928-g4h, L1, R5): the workspace's own
 * `validateEnvelopeStructure` (@webnubs/content-validate) and the reference viewer's own
 * `checkGates` (@webnubs/viewer), through `scripts/check-structure.mjs`. One rule set, so the
 * composer refuses exactly what the learner's page would refuse.
 *
 * ContentCheck's twin in every discipline: this class transports and checks shape; it decides
 * nothing. Argv is an array (no shell), the script and module paths come from config and the
 * workspace, and the widget list travels only on stdin. A missing module, a timeout, a non-zero
 * exit, output that is not JSON, or a result that is not exactly `{faults: [{code, pointer,
 * message}]}` is a ContentCheckFailed: the check did not run, so nothing is written.
 */
final readonly class StructureCheck
{
    public function __construct(
        private string $script,
        private string $workspace,
        private int $timeoutSeconds = 30,
        private string $node = 'node',
        /** Why this binary was chosen (NodeBinary::resolve), for the refusal when it cannot run. */
        private string $nodeReason = 'the default',
    ) {}

    /**
     * @param  list<array<string, mixed>>  $widgets  the whole resulting widget list, configs in object mode
     * @return list<array{code: string, pointer: string, message: string}>
     *
     * @throws ContentCheckFailed
     */
    public function check(array $widgets): array
    {
        $root = rtrim($this->workspace, '/');
        $structure = "{$root}/packages/content-validate/src/envelope-structure.js";
        $gating = "{$root}/packages/viewer/src/gating.js";
        foreach ([$structure, $gating] as $module) {
            if (! is_file($module)) {
                throw self::failed("there is no {$module}. Run `pnpm install` in the workspace ({$this->workspace}).");
            }
        }

        try {
            $input = json_encode(['widgets' => array_values($widgets)], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            throw self::failed("its input could not be encoded ({$e->getMessage()}).");
        }

        try {
            $result = Process::path($this->workspace)
                ->timeout($this->timeoutSeconds)
                ->input($input)
                ->run([$this->node, $this->script, $structure, $gating]);
        } catch (ProcessTimedOutException) {
            throw self::failed("node did not finish within {$this->timeoutSeconds} s.");
        }

        if (in_array($result->exitCode(), [126, 127], true)) {
            throw self::failed(
                "\"{$this->node}\" could not be run (chosen because {$this->nodeReason}). Run `php artisan grout:studio` "
                ."from a shell with node on PATH to record it, or set GROUT_NODE to node's absolute path (config grout.node).",
                $result->errorOutput(),
            );
        }
        if (! $result->successful()) {
            throw self::failed("node exited {$result->exitCode()}.", $result->errorOutput());
        }

        try {
            $decoded = json_decode($result->output(), true, 8, JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            throw self::failed("its output is not JSON ({$e->getMessage()}).", $result->errorOutput());
        }

        return self::faults($decoded) ?? throw self::failed('its output is not a verdict of the expected shape.', $result->errorOutput());
    }

    /** @return list<array{code: string, pointer: string, message: string}>|null */
    private static function faults(mixed $decoded): ?array
    {
        if (! is_array($decoded) || array_keys($decoded) !== ['faults'] || ! is_array($decoded['faults']) || ! array_is_list($decoded['faults'])) {
            return null;
        }

        $faults = [];
        foreach ($decoded['faults'] as $fault) {
            if (! is_array($fault) || array_keys($fault) !== ['code', 'pointer', 'message']
                || ! is_string($fault['code']) || ! is_string($fault['pointer']) || ! is_string($fault['message'])) {
                return null;
            }
            $faults[] = $fault;
        }

        return $faults;
    }

    private static function failed(string $why, string $stderr = ''): ContentCheckFailed
    {
        $tail = implode("\n", array_slice(preg_split('/\R/', rtrim($stderr)) ?: [], -20));

        return new ContentCheckFailed(
            "The server's structure check could not run, so nothing was saved: {$why}"
            .($tail === '' ? '' : "\nnode stderr (last 20 lines):\n{$tail}")
        );
    }
}
