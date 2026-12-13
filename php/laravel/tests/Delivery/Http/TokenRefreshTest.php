<?php

namespace Tests\Delivery\Http;

use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use PHPUnit\Framework\Attributes\Test;
use Tests\Delivery\Fixtures\FixedLearnerResolver;
use WebNubs\Laravel\Delivery\Access\AccessTokens;
use WebNubs\Laravel\Delivery\Learner\LearnerResolver;
use WebNubs\Laravel\Delivery\Models\AccessTokenRecord;

class TokenRefreshTest extends DeliveryTestCase
{
    private const URL_TOKENS = '/webnubs/tokens';

    #[Test]
    public function a_refresh_mints_a_token_for_the_session_learner(): void
    {
        $this->withSession(['grout.learner_key' => str_repeat('c', 32)]);
        $plain = $this->postJson(self::URL_TOKENS, ['contentInstanceId' => 'estimation-demo'])->assertOk()->json('token');

        $row = app(AccessTokens::class)->find($plain);
        $this->assertSame(str_repeat('c', 32), $row->learnerKey);
        $this->assertSame('estimation-demo', $row->contentId);
    }

    #[Test]
    public function the_response_carries_the_token_and_nothing_else(): void
    {
        $this->withSession(['grout.learner_key' => str_repeat('c', 32)]);

        $json = $this->postJson(self::URL_TOKENS, ['contentInstanceId' => 'estimation-demo'])->assertOk()->json();

        $this->assertSame(['token'], array_keys($json));
        $this->assertStringNotContainsString(str_repeat('c', 32), json_encode($json));
    }

    #[Test]
    public function a_refresh_needs_the_csrf_token(): void
    {
        $this->app->bind(PreventRequestForgery::class, fn ($app) => new class($app, $app['encrypter']) extends PreventRequestForgery
        {
            protected function runningUnitTests()
            {
                return false;
            }
        });

        $this->postJson(self::URL_TOKENS, ['contentInstanceId' => 'estimation-demo'])->assertStatus(419);
    }

    #[Test]
    public function no_token_is_minted_for_unknown_content(): void
    {
        $this->withSession(['grout.learner_key' => str_repeat('c', 32)]);

        $this->postJson(self::URL_TOKENS, ['contentInstanceId' => 'no-such'])->assertNotFound();
        $this->postJson(self::URL_TOKENS, [])->assertUnprocessable();
        $this->postJson(self::URL_TOKENS, ['contentInstanceId' => 'estimation-demo', 'token' => 7])->assertUnprocessable();
        $this->assertSame(0, AccessTokenRecord::count());
    }

    #[Test]
    public function an_expired_token_refreshes_for_its_own_learner_after_the_session_lapsed(): void
    {
        $tokens = app(AccessTokens::class);
        $expired = $tokens->mint(str_repeat('e', 32), 'estimation-demo');
        $this->travel(config('webnubs.delivery.token_ttl') + 1)->seconds();

        $this->flushSession();
        $plain = $this->postJson(self::URL_TOKENS, ['contentInstanceId' => 'estimation-demo', 'token' => $expired])->assertOk()->json('token');

        $this->assertSame(str_repeat('e', 32), $tokens->find($plain)->learnerKey);
        $this->assertSame(str_repeat('e', 32), session('grout.learner_key'), 'the lapsed session gets its learner back');
    }

    #[Test]
    public function a_lapsed_session_without_a_usable_token_is_refused_rather_than_given_a_new_learner(): void
    {
        $this->flushSession();
        $this->postJson(self::URL_TOKENS, ['contentInstanceId' => 'estimation-demo'])
            ->assertUnauthorized()->assertExactJson(['ok' => false, 'code' => 'unauthenticated']);

        $old = app(AccessTokens::class)->mint(str_repeat('e', 32), 'estimation-demo');
        $this->travel(config('webnubs.delivery.token_ttl') + config('webnubs.delivery.token_refresh_grace') + 1)->seconds();
        $this->postJson(self::URL_TOKENS, ['contentInstanceId' => 'estimation-demo', 'token' => $old])->assertUnauthorized();

        $this->assertNull(session('grout.learner_key'));
        $this->assertSame(1, AccessTokenRecord::count());
    }

    #[Test]
    public function a_token_for_other_content_cannot_refresh_this_one(): void
    {
        $token = app(AccessTokens::class)->mint(str_repeat('e', 32), 'photosynthesis-demo');

        $this->postJson(self::URL_TOKENS, ['contentInstanceId' => 'estimation-demo', 'token' => $token])
            ->assertForbidden()->assertExactJson(['ok' => false, 'code' => 'forbidden']);
    }

    #[Test]
    public function a_platform_learner_is_asked_not_minted_and_the_session_is_left_alone(): void
    {
        $this->app->bind(LearnerResolver::class, fn () => new FixedLearnerResolver('user-42'));

        $plain = $this->postJson(self::URL_TOKENS, ['contentInstanceId' => 'estimation-demo'])->assertOk()->json('token');
        $this->assertSame('user-42', app(AccessTokens::class)->find($plain)->learnerKey);

        // A token's learner is still its learner, and the platform's session is not written to.
        $old = app(AccessTokens::class)->mint('user-7', 'estimation-demo');
        $this->flushSession();
        $again = $this->postJson(self::URL_TOKENS, ['contentInstanceId' => 'estimation-demo', 'token' => $old])->assertOk()->json('token');
        $this->assertSame('user-7', app(AccessTokens::class)->find($again)->learnerKey);
        $this->assertNull(session('grout.learner_key'));
    }

    #[Test]
    public function a_platform_with_nobody_signed_in_is_refused(): void
    {
        $this->app->bind(LearnerResolver::class, fn () => new FixedLearnerResolver(null));

        $this->postJson(self::URL_TOKENS, ['contentInstanceId' => 'estimation-demo'])->assertUnauthorized();
        $this->assertSame(0, AccessTokenRecord::count());
    }
}
