<?php

namespace App\Console\Commands\Conformance;

use Illuminate\Console\Command;
use JsonException;
use stdClass;

/**
 * The host conformance tier's adapter contract, held once (D-01).
 *
 * The tier (packages/conformance/src/host-tier/adapter.js) writes one JSON request to a
 * command's stdin and reads one JSON answer from its stdout. An answer, including the host
 * refusing, is exit 0 with `{"outcome": ...}`. ANYTHING ELSE is read as a broken adapter, never
 * as the host refusing: a crash that counted as a refusal would score a clean pass on the
 * requirements that exist to make hosts fail closed.
 *
 * So this class:
 *  - refuses, non-zero with a sentence on stderr, unless `grout.conformance.enabled` is
 *    strictly true, exactly as the conformance content and the author page are gated;
 *  - reads stdin through the container binding `grout.conformance.stdin` (a callable returning
 *    a string; the default reads STDIN, capped at the tier's own 8 MiB). Tests rebind it;
 *  - decodes in OBJECT mode, so `{}` stays `{}` and a key like `__proto__` survives, and
 *    refuses anything that is not a JSON object;
 *  - hands the request to the subclass's answer() and prints what it returns to stdout alone.
 *    Diagnostics go to stderr only.
 *
 * It catches nothing from answer() but its own MalformedRequest. A subclass maps a service's
 * DECLARED refusal (an InstallRefused, a ConfigVersionMismatch) to an outcome word; anything
 * else propagates to a non-zero exit, which the tier reports as a broken adapter and never as
 * the host refusing.
 *
 * An adapter is a TRANSLATOR. It parses the suite's wire format, calls the service the real
 * route or command calls, and maps that service's own verdict to the outcome word. It never
 * checks a digest, compares a revision, walks a schema or reads a records binding itself: an
 * adapter that re-implemented the host's logic would produce a grade of the adapter.
 */
abstract class AdapterCommand extends Command
{
    /** The tier's own per-stream cap (adapter.js OUTPUT_CAP). */
    public const MAX_STDIN_BYTES = 8 * 1024 * 1024;

    private const JSON_DEPTH = 512;

    private const OUT_FLAGS = JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR;

    /**
     * The host's answer to one request, as the value to print.
     *
     * @return array<string, mixed>|stdClass
     */
    abstract protected function answer(stdClass $request): array|stdClass;

    public function handle(): int
    {
        if (config('grout.conformance.enabled') !== true) {
            return $this->refuse('The grout:conformance:* commands run only where grout.conformance.enabled is strictly true '
                .'(by default, APP_ENV=local). Nothing was read or answered.');
        }

        $raw = (string) ($this->laravel->bound('grout.conformance.stdin')
            ? ($this->laravel->make('grout.conformance.stdin'))()
            : self::readStdin());

        if (strlen($raw) > self::MAX_STDIN_BYTES) {
            return $this->refuse('The request is over '.self::MAX_STDIN_BYTES.' bytes, the tier\'s own cap. Nothing was answered.');
        }

        try {
            $request = json_decode($raw, false, self::JSON_DEPTH, JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            return $this->refuse("The request on stdin is not JSON: {$e->getMessage()}");
        }

        if (! $request instanceof stdClass) {
            return $this->refuse('The request on stdin must be a JSON object.');
        }

        try {
            $answer = $this->answer($request);
        } catch (MalformedRequest $e) {
            return $this->refuse("The request does not follow the tier's wire format: {$e->getMessage()}");
        }

        $this->output->write(json_encode($answer, self::OUT_FLAGS));

        return self::SUCCESS;
    }

    /** A malformed request: a non-zero exit and one sentence on stderr, never an outcome. */
    protected function refuse(string $why): int
    {
        $this->output->getErrorStyle()->writeln($why);

        return self::FAILURE;
    }

    private static function readStdin(): string
    {
        $read = stream_get_contents(STDIN, self::MAX_STDIN_BYTES + 1);

        return $read === false ? '' : $read;
    }
}
