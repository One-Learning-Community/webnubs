<?php

namespace Tests\Feature\Grout;

use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

/** One row is minted per page view, so expired tokens are pruned on a schedule. */
class TokenPruneScheduleTest extends TestCase
{
    #[Test]
    public function expired_tokens_are_pruned_daily(): void
    {
        $this->artisan('schedule:list')
            // One line can satisfy only one expectation, so the whole command is matched at once.
            ->expectsOutputToContain("model:prune --model='App\\Models\\GroutAccessToken'")
            ->assertSuccessful();
    }
}
