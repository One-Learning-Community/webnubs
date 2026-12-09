<?php

namespace App\Grout\Installer;

use Illuminate\Process\Exceptions\ProcessTimedOutException;
use Illuminate\Support\Facades\Process;
use JsonException;

/**
 * The install gate for form schemas: FORM-004, FORM-005, FORM-019, FORM-020 (together FORM-021)
 * and FORM-041.
 *
 * Every rule runs in ONE place, `verifyFormSchema` from the workspace's @webnubs/form-schema,
 * through `scripts/check-form-schema.mjs`, which only labels each problem with its FORM rule.
 * This class transports bytes and formats the refusal; it decides no rule itself.
 *
 * The node run is fail-closed. A timeout, a non-zero exit, stdout that is not JSON, a result
 * that is not one verdict per document, a verdict of the wrong shape, or an `ok` verdict without
 * an integer `configVersion` of at least 1 is a refusal: the gate could not run, so nothing is
 * installed. Ajv strict-mode warnings on stderr with exit 0 are not failures.
 *
 * Argv is an array (no shell), the script and verifier paths come from config, and the
 * documents travel only on stdin.
 *
 * Only an install that lists a form schema calls this. A module-only install never needs node.
 */
final readonly class FormSchemaGate
{
    public function __construct(
        private string $script,
        private string $workspace,
        private int $timeoutSeconds = 60,
    ) {}

    /**
     * @param  list<array{file: string, module: string, text: string}>  $items  one per form-schema.json:
     *                                                                          its source path, its module's path, its exact bytes
     * @return list<array{ok: bool, configVersion: ?int, problems: list<array{rule: string, path: string, message: string}>}>
     *
     * @throws InstallRefused when any document is refused, or the gate could not run
     */
    public function check(array $items): array
    {
        if ($items === []) {
            return [];
        }

        $verdicts = $this->run($items);

        $lines = [];
        foreach ($verdicts as $i => $verdict) {
            foreach ($verdict['problems'] as $problem) {
                $lines[] = InstallRefused::line($items[$i]['file'], $items[$i]['module'], $problem['rule'], $problem['path'], $problem['message']);
            }
        }

        if ($lines !== []) {
            $refused = count(array_filter($verdicts, fn (array $v) => ! $v['ok']));
            throw InstallRefused::withLines(
                "The form schema install gate refused {$refused} of ".count($items).' form schema(s) '
                .'(FORM-004, FORM-005, FORM-019, FORM-020, FORM-041):',
                $lines,
            );
        }

        return $verdicts;
    }

    /**
     * @param  list<array{file: string, module: string, text: string}>  $items
     * @return list<array{ok: bool, configVersion: ?int, problems: list<array{rule: string, path: string, message: string}>}>
     */
    private function run(array $items): array
    {
        $verifier = rtrim($this->workspace, '/').'/packages/form-schema/src/verify.js';
        if (! is_file($verifier)) {
            throw self::couldNotRun("there is no verifier at \"{$verifier}\". Run `pnpm install` in the workspace ({$this->workspace}).");
        }

        // JSON cannot carry bytes that are not UTF-8, and substituting them would check other
        // bytes than the ones installed. Such a document is not JSON (RFC 8259 §8.1), so it is
        // answered here without a round trip, as the script answers any document it cannot parse.
        $verdicts = [];
        $send = [];
        foreach ($items as $i => $item) {
            if (! mb_check_encoding($item['text'], 'UTF-8')) {
                $verdicts[$i] = ['ok' => false, 'configVersion' => null, 'problems' => [
                    ['rule' => 'FORM-005', 'path' => '', 'message' => 'not valid JSON: the bytes are not UTF-8'],
                ]];

                continue;
            }
            $send[$i] = ['label' => (string) $i, 'text' => $item['text']];
        }

        if ($send !== []) {
            foreach ($this->runNode($verifier, array_values($send)) as $j => $verdict) {
                $verdicts[array_keys($send)[$j]] = $verdict;
            }
        }

        ksort($verdicts);

        return array_values($verdicts);
    }

    /**
     * @param  list<array{label: string, text: string}>  $send
     * @return list<array{ok: bool, configVersion: ?int, problems: list<array{rule: string, path: string, message: string}>}>
     */
    private function runNode(string $verifier, array $send): array
    {
        try {
            $result = Process::path($this->workspace)
                ->timeout($this->timeoutSeconds)
                ->input(json_encode($send, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR))
                ->run(['node', $this->script, $verifier]);
        } catch (ProcessTimedOutException) {
            throw self::couldNotRun("node did not finish within {$this->timeoutSeconds} s.");
        }

        if (! $result->successful()) {
            throw self::couldNotRun("node exited {$result->exitCode()}.", $result->errorOutput());
        }

        try {
            $decoded = json_decode($result->output(), true, 32, JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            throw self::couldNotRun("its output is not JSON ({$e->getMessage()}).", $result->errorOutput());
        }

        if (! is_array($decoded) || ! array_is_list($decoded) || count($decoded) !== count($send)) {
            throw self::couldNotRun('its output is not one verdict per form schema.', $result->errorOutput());
        }

        $verdicts = [];
        foreach ($decoded as $j => $verdict) {
            $verdicts[] = self::verdict($verdict, $send[$j]['label'])
                ?? throw self::couldNotRun("verdict {$j} is not of the expected shape.", $result->errorOutput());
        }

        return $verdicts;
    }

    /** @return array{ok: bool, configVersion: ?int, problems: list<array{rule: string, path: string, message: string}>}|null */
    private static function verdict(mixed $verdict, string $label): ?array
    {
        if (! is_array($verdict) || ($verdict['label'] ?? null) !== $label || ! is_bool($verdict['ok'] ?? null)
            || ! is_array($verdict['problems'] ?? null) || ! array_is_list($verdict['problems'])) {
            return null;
        }

        $problems = [];
        foreach ($verdict['problems'] as $problem) {
            if (! is_array($problem) || ! is_string($problem['rule'] ?? null) || ! is_string($problem['path'] ?? null)
                || ! is_string($problem['message'] ?? null) || preg_match('/^FORM-\d{3}$/D', $problem['rule']) !== 1) {
                return null;
            }
            $problems[] = ['rule' => $problem['rule'], 'path' => $problem['path'], 'message' => $problem['message']];
        }

        $configVersion = $verdict['configVersion'] ?? null;
        if ($verdict['ok'] && (! is_int($configVersion) || $configVersion < 1 || $problems !== [])) {
            return null;
        }
        if (! $verdict['ok'] && $problems === []) {
            return null;
        }

        return ['ok' => $verdict['ok'], 'configVersion' => $verdict['ok'] ? $configVersion : null, 'problems' => $problems];
    }

    private static function couldNotRun(string $why, string $stderr = ''): InstallRefused
    {
        $tail = implode("\n", array_slice(preg_split('/\R/', rtrim($stderr)) ?: [], -20));

        return new InstallRefused(
            "The form schema install gate could not run, so nothing was installed: {$why}"
            .($tail === '' ? '' : "\nnode stderr (last 20 lines):\n{$tail}")
        );
    }
}
