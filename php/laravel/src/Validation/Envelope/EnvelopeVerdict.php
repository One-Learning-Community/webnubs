<?php

namespace WebNubs\Laravel\Validation\Envelope;

final readonly class EnvelopeVerdict
{
    /** @param list<EnvelopeFault> $faults */
    public function __construct(public bool $valid, public array $faults) {}
}
