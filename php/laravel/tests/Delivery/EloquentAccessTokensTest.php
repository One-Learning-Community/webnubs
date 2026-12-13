<?php

namespace Tests\Delivery;

use PHPUnit\Framework\Attributes\Test;
use Tests\PackageTestCase;
use WebNubs\Laravel\Delivery\Access\AccessToken;
use WebNubs\Laravel\Delivery\Access\AccessTokens;
use WebNubs\Laravel\Delivery\Access\EloquentAccessTokens;
use WebNubs\Laravel\Delivery\Models\AccessTokenRecord;

class EloquentAccessTokensTest extends PackageTestCase
{
    private const LEARNER = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

    private function tokens(): AccessTokens
    {
        return $this->app->make(AccessTokens::class);
    }

    #[Test]
    public function the_default_is_eloquent(): void
    {
        $this->assertInstanceOf(EloquentAccessTokens::class, $this->tokens());
    }

    #[Test]
    public function a_minted_token_is_stored_only_as_its_hash(): void
    {
        $plain = $this->tokens()->mint(self::LEARNER, 'token-demo');

        $this->assertMatchesRegularExpression('/\Agrt_[A-Za-z0-9_-]{43}\z/', $plain);
        $row = AccessTokenRecord::sole();
        $this->assertSame(hash('sha256', $plain), $row->token_hash);
        $this->assertSame(self::LEARNER, $row->learner_key);
        $this->assertSame('token-demo', $row->content_id);
        foreach ($row->getAttributes() as $value) {
            $this->assertStringNotContainsString(substr($plain, 4), (string) $value);
        }
    }

    #[Test]
    public function find_answers_only_an_unexpired_known_token(): void
    {
        $tokens = $this->tokens();
        $plain = $tokens->mint(self::LEARNER, 'token-demo');

        $found = $tokens->find($plain);
        $this->assertInstanceOf(AccessToken::class, $found);
        $this->assertSame(self::LEARNER, $found->learnerKey);
        $this->assertSame('token-demo', $found->contentId);
        $this->assertGreaterThan(now()->getTimestamp(), $found->expiresAt->getTimestamp());
        $this->assertNull($tokens->find('grt_'.str_repeat('A', 43)));
        $this->assertNull($tokens->find('not a token'));
        $this->assertNull($tokens->find(''));

        $this->travel(config('webnubs.delivery.token_ttl') + 1)->seconds();
        $this->assertNull($tokens->find($plain));
    }

    #[Test]
    public function find_for_refresh_accepts_an_expired_token_within_the_grace_only(): void
    {
        $tokens = $this->tokens();
        $plain = $tokens->mint(self::LEARNER, 'token-demo');
        $ttl = config('webnubs.delivery.token_ttl');
        $grace = config('webnubs.delivery.token_refresh_grace');

        $this->travel($ttl + 1)->seconds();
        $this->assertNull($tokens->find($plain));
        $this->assertSame('token-demo', $tokens->findForRefresh($plain)?->contentId);

        $this->travelTo(now()->addSeconds($grace));
        $this->assertNull($tokens->findForRefresh($plain));
    }

    #[Test]
    public function prune_deletes_only_tokens_expired_beyond_the_refresh_grace(): void
    {
        $tokens = $this->tokens();
        $ttl = config('webnubs.delivery.token_ttl');
        $grace = config('webnubs.delivery.token_refresh_grace');

        $old = $tokens->mint('a'.str_repeat('0', 31), 'token-demo');
        $this->travel($ttl + $grace - 10)->seconds();
        $recent = $tokens->mint('b'.str_repeat('0', 31), 'token-demo');
        $this->assertSame(0, $tokens->prune());

        $this->travel(11)->seconds();
        // $old expired $grace + 1 seconds ago; $recent is live.
        $this->assertSame(1, $tokens->prune());
        $this->assertSame(1, AccessTokenRecord::count());
        $this->assertNull($tokens->findForRefresh($old));
        $this->assertNotNull($tokens->find($recent));
    }
}
