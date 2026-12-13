<?php

namespace Tests\Feature\Grout;

use Carbon\CarbonImmutable;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;
use WebNubs\Laravel\Delivery\Access\AccessTokens;

/**
 * One row is minted per page view, so expired tokens are pruned on a schedule. The pruning itself
 * (what counts as expired beyond the refresh grace) is webnubs/laravel's, tested there.
 */
class TokenPruneScheduleTest extends TestCase
{
    use RefreshDatabase;

    #[Test]
    public function expired_tokens_are_pruned_daily(): void
    {
        $this->artisan('schedule:list')
            ->expectsOutputToContain('webnubs:prune-access-tokens')
            ->assertSuccessful();
    }

    #[Test]
    public function the_scheduled_task_prunes_through_the_packages_access_tokens(): void
    {
        app(AccessTokens::class)->mint(str_repeat('a', 32), 'estimation-demo');
        $task = collect(app(Schedule::class)->events())->first(fn ($event) => $event->description === 'webnubs:prune-access-tokens');
        $this->assertNotNull($task, 'the prune task is not scheduled');
        $this->assertSame('0 0 * * *', $task->expression);

        // Before the refresh grace has passed the row stays; after it, the scheduled task removes it.
        $task->run($this->app);
        $this->assertSame(1, DB::table('webnubs_access_tokens')->count());
        $this->travelTo(CarbonImmutable::now()->addSeconds((int) config('webnubs.delivery.token_ttl') + (int) config('webnubs.delivery.token_refresh_grace') + 60));
        $task->run($this->app);
        $this->assertSame(0, DB::table('webnubs_access_tokens')->count());
    }
}
