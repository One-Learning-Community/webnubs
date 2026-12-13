<?php

namespace WebNubs\Laravel\Delivery\Http;

use Illuminate\Http\JsonResponse;
use RuntimeException;

/**
 * A request the endpoints refuse: a status and a JSON body. It renders itself, so a service that
 * throws it answers the same way whether the package's route or a host's own route called it.
 *
 * The body is `{ok:false, code}` except for a malformed request (422), which carries the shape
 * Laravel's own validation uses: `{message, errors: {field: [message]}}`.
 */
final class Refusal extends RuntimeException
{
    /** @param array<string, mixed> $body */
    private function __construct(public readonly int $status, public readonly array $body, string $message)
    {
        parent::__construct($message, $status);
    }

    public static function unauthenticated(): self
    {
        return self::coded(401, 'unauthenticated');
    }

    public static function forbidden(): self
    {
        return self::coded(403, 'forbidden');
    }

    public static function notFound(): self
    {
        return self::coded(404, 'not_found');
    }

    public static function tooLarge(): self
    {
        return self::coded(413, 'too_large');
    }

    public static function unprocessable(string $field, string $message): self
    {
        return new self(422, ['message' => $message, 'errors' => [$field => [$message]]], $message);
    }

    public function render(): JsonResponse
    {
        return new JsonResponse($this->body, $this->status);
    }

    /** A refusal is an answer, not a fault: nothing to log. */
    public function report(): bool
    {
        return false;
    }

    private static function coded(int $status, string $code): self
    {
        return new self($status, ['ok' => false, 'code' => $code], $code);
    }
}
