<?php

namespace Tests\Feature\Grout;

use App\Grout\Access\AccessTokens;
use App\Grout\Learner\LearnerResolver;
use App\Grout\Learner\RequestLearnerResolver;
use App\Models\ContentInstance;
use App\Models\LearnerState;
use Database\Seeders\DemoContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

/**
 * The learner seam as a platform with its own users rebinds it (README, "The learner resolver
 * seam"): the PAGE learner is the platform's; a bearer request's learner is always its token's.
 */
class LearnerSeamTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/grout/state/estimation-demo/estimation-earth-circumference';

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(DemoContentSeeder::class);
        $this->app->when(RequestLearnerResolver::class)->needs(LearnerResolver::class)->give(fn () => new class implements LearnerResolver
        {
            public function current(Request $request): string
            {
                return 'platform-user-1';
            }
        });
    }

    #[Test]
    public function a_rebound_page_learner_mints_the_token_and_the_token_names_the_row(): void
    {
        $plain = $this->postJson('/grout/tokens', ['contentInstanceId' => 'estimation-demo'])->assertOk()->json('token');
        $this->assertSame('platform-user-1', app(AccessTokens::class)->find($plain)->learner_key);

        $this->call('PUT', self::URL, [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
            'HTTP_AUTHORIZATION' => "Bearer {$plain}",
        ], '{"value":1}')->assertExactJson(['ok' => true]);
        $this->assertSame('platform-user-1', LearnerState::sole()->learner_key);
    }

    #[Test]
    public function a_bearer_request_is_its_tokens_learner_whatever_the_page_learner_is(): void
    {
        $plain = app(AccessTokens::class)->mint('someone-else', ContentInstance::where('public_id', 'estimation-demo')->sole());

        $this->call('PUT', self::URL, [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
            'HTTP_AUTHORIZATION' => "Bearer {$plain}",
        ], '{"value":1}')->assertExactJson(['ok' => true]);
        $this->assertSame('someone-else', LearnerState::sole()->learner_key);
    }
}
