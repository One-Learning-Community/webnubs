<?php

namespace App\Grout\Authoring;

use Illuminate\Process\Exceptions\ProcessTimedOutException;
use Illuminate\Support\Facades\Process;
use JsonException;

/**
 * The browser's two publish checks, run again on the server before a save is written:
 * MIGRATE-044's needs-attention derivation and FORM-026's validation, with the workspace's own
 * `deriveNeedsAttention` (@webnubs/studio-editor) and `validate` (@webnubs/content-validate),
 * through `scripts/check-content.mjs`. There is no PHP JSON-Schema validator here, because two
 * validators are two verdicts.
 *
 * This class transports and checks shape; it decides nothing. Argv is an array (no shell), the
 * script and module paths come from config and the workspace, and the config and schema bytes
 * travel only on stdin. A timeout, a non-zero exit, output that is not JSON, or a result that is
 * not exactly `{needsAttention: [{pointer}], valid, errors: [{pointer, keyword, message}]}` with
 * `valid` equal to "errors is empty" is a ContentCheckFailed: the check did not run, so nothing is
 * written.
 */
final readonly class ContentCheck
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
     * @param  mixed  $config  the edited config, as decoded in object mode (so `{}` stays `{}`)
     * @param  string  $schemaText  the form schema's bytes, verified against the install record
     * @return array{needsAttention: list<array{pointer: string}>, valid: bool, errors: list<array{pointer: string, keyword: string, message: string}>}
     *
     * @throws ContentCheckFailed
     */
    public function check(mixed $config, string $schemaText): array
    {
        $root = rtrim($this->workspace, '/');
        $validate = "{$root}/packages/content-validate/src/index.js";
        $needsAttention = "{$root}/packages/studio-editor/src/needs-attention.js";
        foreach ([$validate, $needsAttention] as $module) {
            if (! is_file($module)) {
                throw self::failed("there is no {$module}. Run `pnpm install` in the workspace ({$this->workspace}).");
            }
        }

        try {
            $input = json_encode(['config' => $config, 'schemaText' => $schemaText], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            throw self::failed("its input could not be encoded ({$e->getMessage()}).");
        }

        try {
            $result = Process::path($this->workspace)
                ->timeout($this->timeoutSeconds)
                ->input($input)
                ->run([$this->node, $this->script, $validate, $needsAttention]);
        } catch (ProcessTimedOutException) {
            throw self::failed("node did not finish within {$this->timeoutSeconds} s.");
        }

        // The shell's "not found" and "cannot execute": node itself never ran.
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
            $decoded = json_decode($result->output(), true, 16, JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            throw self::failed("its output is not JSON ({$e->getMessage()}).", $result->errorOutput());
        }

        return self::verdict($decoded) ?? throw self::failed('its output is not a verdict of the expected shape.', $result->errorOutput());
    }

    /** @return array{needsAttention: list<array{pointer: string}>, valid: bool, errors: list<array{pointer: string, keyword: string, message: string}>}|null */
    private static function verdict(mixed $decoded): ?array
    {
        if (! is_array($decoded) || array_keys($decoded) !== ['needsAttention', 'valid', 'errors']
            || ! is_array($decoded['needsAttention']) || ! array_is_list($decoded['needsAttention'])
            || ! is_bool($decoded['valid'])
            || ! is_array($decoded['errors']) || ! array_is_list($decoded['errors'])) {
            return null;
        }

        $needsAttention = [];
        foreach ($decoded['needsAttention'] as $entry) {
            if (! is_array($entry) || array_keys($entry) !== ['pointer'] || ! is_string($entry['pointer'])) {
                return null;
            }
            $needsAttention[] = ['pointer' => $entry['pointer']];
        }

        $errors = [];
        foreach ($decoded['errors'] as $error) {
            if (! is_array($error) || array_keys($error) !== ['pointer', 'keyword', 'message']
                || ! is_string($error['pointer']) || ! is_string($error['keyword']) || ! is_string($error['message'])) {
                return null;
            }
            $errors[] = $error;
        }

        if ($decoded['valid'] !== ($errors === [])) {
            return null;
        }

        return ['needsAttention' => $needsAttention, 'valid' => $decoded['valid'], 'errors' => $errors];
    }

    private static function failed(string $why, string $stderr = ''): ContentCheckFailed
    {
        $tail = implode("\n", array_slice(preg_split('/\R/', rtrim($stderr)) ?: [], -20));

        return new ContentCheckFailed(
            "The server's content check could not run, so nothing was saved: {$why}"
            .($tail === '' ? '' : "\nnode stderr (last 20 lines):\n{$tail}")
        );
    }
}
