<?php

namespace Tests\Feature\Grout;

use App\Grout\Access\AccessTokens;
use App\Models\ContentInstance;
use App\Models\GroutAccessToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class AccessTokenTest extends TestCase
{
    use RefreshDatabase;

    private function content(): ContentInstance
    {
        return ContentInstance::create(['public_id' => 'token-demo', 'title' => 'T', 'schema_version' => 1, 'widgets' => []]);
    }

    #[Test]
    public function a_minted_token_is_stored_only_as_its_hash(): void
    {
        $plain = app(AccessTokens::class)->mint(str_repeat('a', 32), $this->content());

        $this->assertMatchesRegularExpression('/\Agrt_[A-Za-z0-9_-]{43}\z/', $plain);
        $row = GroutAccessToken::sole();
        $this->assertSame(hash('sha256', $plain), $row->token_hash);
        $this->assertSame(str_repeat('a', 32), $row->learner_key);
        $this->assertSame('token-demo', $row->content_instance_id);
        foreach ($row->getAttributes() as $value) {
            $this->assertStringNotContainsString(substr($plain, 4), (string) $value);
        }
    }

    #[Test]
    public function find_answers_only_an_unexpired_known_token(): void
    {
        $tokens = app(AccessTokens::class);
        $plain = $tokens->mint(str_repeat('a', 32), $this->content());

        $this->assertSame('token-demo', $tokens->find($plain)?->content_instance_id);
        $this->assertNull($tokens->find('grt_'.str_repeat('A', 43)));
        $this->assertNull($tokens->find('not a token'));
        $this->assertNull($tokens->find(''));

        $this->travel(config('grout.token_ttl') + 1)->seconds();
        $this->assertNull($tokens->find($plain));
    }

    #[Test]
    public function expired_tokens_are_prunable(): void
    {
        $content = $this->content();
        app(AccessTokens::class)->mint(str_repeat('a', 32), $content);
        $this->travel(config('grout.token_ttl') + 1)->seconds();
        app(AccessTokens::class)->mint(str_repeat('b', 32), $content);

        $this->assertSame(1, (new GroutAccessToken)->prunable()->count());
    }
}
