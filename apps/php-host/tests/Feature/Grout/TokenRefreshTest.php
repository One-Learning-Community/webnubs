<?php

namespace Tests\Feature\Grout;

use App\Grout\Access\AccessTokens;
use App\Models\ContentInstance;
use App\Models\GroutAccessToken;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class TokenRefreshTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        ContentInstance::create(['public_id' => 'token-demo', 'title' => 'T', 'schema_version' => 1, 'widgets' => []]);
    }

    #[Test]
    public function a_refresh_mints_a_token_for_the_session_learner(): void
    {
        $this->withSession(['grout.learner_key' => str_repeat('c', 32)]);
        $plain = $this->postJson('/grout/tokens', ['contentInstanceId' => 'token-demo'])->assertOk()->json('token');

        $row = app(AccessTokens::class)->find($plain);
        $this->assertSame(str_repeat('c', 32), $row->learner_key);
        $this->assertSame('token-demo', $row->content_instance_id);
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
        $this->postJson('/grout/tokens', ['contentInstanceId' => 'token-demo'])->assertStatus(419);
    }

    #[Test]
    public function no_token_is_minted_for_unknown_or_hidden_content(): void
    {
        config(['grout.conformance.enabled' => false]);
        ContentInstance::create(['public_id' => 'hidden', 'title' => 'H', 'schema_version' => 1, 'widgets' => [], 'conformance' => true]);

        $this->postJson('/grout/tokens', ['contentInstanceId' => 'no-such'])->assertNotFound();
        $this->postJson('/grout/tokens', ['contentInstanceId' => 'hidden'])->assertNotFound();
        $this->postJson('/grout/tokens', [])->assertUnprocessable();
    }

    #[Test]
    public function an_expired_token_refreshes_for_its_own_learner_after_the_session_lapsed(): void
    {
        $tokens = app(AccessTokens::class);
        $expired = $tokens->mint(str_repeat('e', 32), ContentInstance::where('public_id', 'token-demo')->sole());
        $this->travel(config('grout.token_ttl') + 1)->seconds();

        $this->flushSession();
        $plain = $this->postJson('/grout/tokens', ['contentInstanceId' => 'token-demo', 'token' => $expired])->assertOk()->json('token');

        $this->assertSame(str_repeat('e', 32), $tokens->find($plain)->learner_key);
        $this->assertSame(str_repeat('e', 32), session('grout.learner_key'), 'the lapsed session gets its learner back');
    }

    #[Test]
    public function a_lapsed_session_without_a_usable_token_is_refused_rather_than_given_a_new_learner(): void
    {
        $this->flushSession();
        $this->postJson('/grout/tokens', ['contentInstanceId' => 'token-demo'])
            ->assertUnauthorized()->assertExactJson(['ok' => false, 'code' => 'unauthenticated']);

        $old = app(AccessTokens::class)->mint(str_repeat('e', 32), ContentInstance::where('public_id', 'token-demo')->sole());
        $this->travel(config('grout.token_ttl') + config('grout.token_refresh_grace') + 1)->seconds();
        $this->postJson('/grout/tokens', ['contentInstanceId' => 'token-demo', 'token' => $old])->assertUnauthorized();

        $this->assertNull(session('grout.learner_key'));
        $this->assertSame(1, GroutAccessToken::count());
    }

    #[Test]
    public function a_token_for_other_content_cannot_refresh_this_one(): void
    {
        $other = ContentInstance::create(['public_id' => 'other-demo', 'title' => 'O', 'schema_version' => 1, 'widgets' => []]);
        $token = app(AccessTokens::class)->mint(str_repeat('e', 32), $other);

        $this->postJson('/grout/tokens', ['contentInstanceId' => 'token-demo', 'token' => $token])
            ->assertForbidden()->assertExactJson(['ok' => false, 'code' => 'forbidden']);
    }
}
