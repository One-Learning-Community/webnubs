<?php

namespace WebNubs\Laravel\Delivery\Http;

use JsonException;
use stdClass;
use Throwable;
use WebNubs\Laravel\Delivery\Incidents\IncidentLog;
use WebNubs\Laravel\Delivery\State\AttemptRecord;
use WebNubs\Laravel\Delivery\State\StateScope;
use WebNubs\Laravel\Delivery\State\StateStore;

/**
 * The adapter's readState and writeState, as a service.
 *
 * REFUSALS ANSWER `{ok:false, code}` with HTTP 200, because the browser adapter maps every non-2xx
 * to `transport`, and `budget` and `payload` are different facts a widget branches on. Each
 * refusal is also recorded as an incident for the operator (STATE-018).
 */
final class StateEndpoint
{
    public function __construct(private readonly StateStore $store, private readonly IncidentLog $incidents) {}

    /** @return array{ok: true, found: false}|array{ok: true, found: true, value: mixed} */
    public function read(StateScope $scope): array
    {
        $stored = $this->store->read($scope);

        return $stored === null
            ? ['ok' => true, 'found' => false]
            : ['ok' => true, 'found' => true, 'value' => AttemptRecord::decodeValue($stored)];
    }

    /**
     * The value is read from the raw body in object mode, never through `$request->json()`, which
     * decodes assoc and turns `{}` into `[]`.
     *
     * Never answers ok for a write that did not commit (STATE-015). A store failure is recorded as
     * a `transport` incident (STATE-018) and rethrown, so the framework logs it and answers 5xx,
     * which the adapter reports to the widget as `transport`.
     *
     * @return array{ok: true}|array{ok: false, code: string}
     */
    /** The viewer's own record, read on read()'s terms. */
    public function readHostRecord(StateScope $scope): array
    {
        $stored = $this->store->readHostRecord($scope);

        return $stored === null
            ? ['ok' => true, 'found' => false]
            : ['ok' => true, 'found' => true, 'value' => AttemptRecord::decodeValue($stored)];
    }

    /** The viewer's own record, written on write()'s terms: the same body, ceiling and refusals. */
    public function writeHostRecord(StateScope $scope, string $rawBody): array
    {
        return $this->writeWith($scope, $rawBody, fn (string $canonical) => $this->store->writeHostRecord($scope, $canonical));
    }

    public function write(StateScope $scope, string $rawBody): array
    {
        return $this->writeWith($scope, $rawBody, fn (string $canonical) => $this->store->write($scope, $canonical));
    }

    /** @param  callable(string): \WebNubs\Laravel\Delivery\State\WriteOutcome  $commit */
    private function writeWith(StateScope $scope, string $rawBody, callable $commit): array
    {
        // Before decoding: a body this large cannot hold a value that fits, and decoding it would
        // be work done only to refuse it.
        $bytes = strlen($rawBody);
        if ($bytes > $this->store->maxRequestBytes()) {
            return $this->refuse($scope, 'budget', [
                'requestBytes' => $bytes,
                'ceilingBytes' => $this->store->maxRequestBytes(),
                'decoded' => false,
            ]);
        }

        try {
            $body = AttemptRecord::decodeValue($rawBody, 1);
        } catch (JsonException $e) {
            return $this->refuse($scope, 'payload', ['error' => $e->getMessage()]);
        }

        if (! $body instanceof stdClass || ! property_exists($body, 'value')) {
            return $this->refuse($scope, 'payload', ['error' => 'The body must be a JSON object with a "value" member.']);
        }

        try {
            $outcome = $commit(AttemptRecord::encodeValue($body->value));
        } catch (Throwable $e) {
            try {
                $this->incidents->recordRefusal($scope, 'transport', ['error' => class_basename($e)]);
            } catch (Throwable) {
                // The store is failing; the rethrow below is what reaches the log.
            }

            throw $e;
        }

        return $outcome->accepted ? ['ok' => true] : ['ok' => false, 'code' => (string) $outcome->code];
    }

    /**
     * @param  array<string, mixed>  $detail
     * @return array{ok: false, code: string}
     */
    private function refuse(StateScope $scope, string $code, array $detail): array
    {
        $this->incidents->recordRefusal($scope, $code, $detail);

        return ['ok' => false, 'code' => $code];
    }
}
