<?php

namespace WebNubs\Laravel\Delivery\Access;

use DateTimeInterface;

/** A verified bearer token: one learner, one content id, a short life. */
final readonly class AccessToken
{
    public function __construct(
        public string $learnerKey,
        public string $contentId,
        public DateTimeInterface $expiresAt,
    ) {}
}
