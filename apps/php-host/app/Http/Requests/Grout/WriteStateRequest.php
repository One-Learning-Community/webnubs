<?php

namespace App\Http\Requests\Grout;

use App\Grout\Learner\LearnerResolver;
use App\Grout\State\AttemptRecord;
use App\Grout\State\StateStore;
use Illuminate\Http\Exceptions\HttpResponseException;
use JsonException;
use stdClass;

/**
 * A PUT of one widget's state: the raw body `{"value": <any JSON>}`.
 *
 * THE VALUE IS READ FROM THE RAW BODY IN OBJECT MODE, never through `$this->json()` or
 * `$this->input()`: both decode assoc, which turns `{}` into `[]` and `{"0":"z"}` into
 * `["z"]`.
 *
 * REFUSALS ANSWER HTTP 200 `{ok:false, code}`, because the browser adapter maps every non-2xx
 * to `transport`, and `budget` and `payload` are different facts a widget branches on. Each
 * refusal is also recorded as an incident for the operator (STATE-018).
 */
class WriteStateRequest extends ScopedStateRequest
{
    private string $canonicalValue;

    protected function prepareForValidation(): void
    {
        parent::prepareForValidation();

        // Before decoding: a body this large cannot hold a value that fits (see
        // config/grout.php), and decoding it would be work done only to refuse it.
        $store = $this->store();
        $requestBytes = strlen($this->getContent());

        if ($requestBytes > $store->maxRequestBytes()) {
            $this->refuse('budget', [
                'requestBytes' => $requestBytes,
                'ceilingBytes' => $store->maxRequestBytes(),
                'decoded' => false,
            ]);
        }
    }

    protected function passedValidation(): void
    {
        try {
            $body = AttemptRecord::decodeValue($this->getContent(), 1);
        } catch (JsonException $e) {
            $this->refuse('payload', ['error' => $e->getMessage()]);
        }

        if (! $body instanceof stdClass || ! property_exists($body, 'value')) {
            $this->refuse('payload', ['error' => 'The body must be a JSON object with a "value" member.']);
        }

        $this->canonicalValue = AttemptRecord::encodeValue($body->value);
    }

    /** The value, in AttemptRecord's canonical encoding. */
    public function stateValue(): string
    {
        return $this->canonicalValue;
    }

    /** @param array<string, mixed> $detail */
    private function refuse(string $code, array $detail): never
    {
        $this->store()->recordRefusal($this->scope(app(LearnerResolver::class)), $code, $detail);

        throw new HttpResponseException(response()->json(['ok' => false, 'code' => $code]));
    }

    private function store(): StateStore
    {
        return app(StateStore::class);
    }
}
