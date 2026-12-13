<?php

namespace Tests\Delivery\Fixtures;

use Illuminate\Http\Request;
use WebNubs\Laravel\Delivery\Learner\LearnerResolver;

/** A platform's signed-in user as the page learner: the same key whatever the session holds. */
final class FixedLearnerResolver implements LearnerResolver
{
    public function __construct(private readonly ?string $key) {}

    public function current(Request $request): string
    {
        return $this->key ?? 'minted-'.bin2hex(random_bytes(4));
    }

    public function known(Request $request): ?string
    {
        return $this->key;
    }
}
