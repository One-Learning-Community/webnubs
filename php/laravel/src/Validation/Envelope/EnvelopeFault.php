<?php

namespace WebNubs\Laravel\Validation\Envelope;

use JsonSerializable;

/** One contradiction in a content document: a stable code, where it sits, and what is wrong. */
final readonly class EnvelopeFault implements JsonSerializable
{
    public function __construct(public string $code, public string $pointer, public string $message) {}

    /** @return array{code: string, pointer: string, message: string} */
    public function jsonSerialize(): array
    {
        return ['code' => $this->code, 'pointer' => $this->pointer, 'message' => $this->message];
    }
}
