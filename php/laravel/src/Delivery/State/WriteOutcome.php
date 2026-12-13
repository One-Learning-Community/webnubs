<?php

namespace WebNubs\Laravel\Delivery\State;

/**
 * What a state write came to: accepted, or refused whole with a code (STATE-014).
 */
final readonly class WriteOutcome
{
    /** @param array<string, mixed> $detail */
    private function __construct(
        public bool $accepted,
        public ?string $code = null,
        public array $detail = [],
    ) {}

    public static function accepted(): self
    {
        return new self(true);
    }

    /** @param array<string, mixed> $detail */
    public static function refused(string $code, array $detail = []): self
    {
        return new self(false, $code, $detail);
    }
}
