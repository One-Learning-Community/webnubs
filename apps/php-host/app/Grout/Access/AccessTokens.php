<?php

namespace App\Grout\Access;

use App\Models\ContentInstance;
use App\Models\GroutAccessToken;

/**
 * Mints and finds bearer tokens. A token is `grt_` plus 256 random bits in base64url; the row
 * holds its SHA-256, so a database read discloses no usable credential.
 */
final readonly class AccessTokens
{
    public const PATTERN = '/\Agrt_[A-Za-z0-9_-]{43}\z/';

    public function __construct(private int $ttlSeconds, private int $refreshGraceSeconds = 0) {}

    public function mint(string $learnerKey, ContentInstance $content): string
    {
        $plain = 'grt_'.rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');

        GroutAccessToken::create([
            'token_hash' => hash('sha256', $plain),
            'learner_key' => $learnerKey,
            'content_instance_id' => $content->public_id,
            'expires_at' => now()->addSeconds($this->ttlSeconds),
        ]);

        return $plain;
    }

    public function find(string $plain): ?GroutAccessToken
    {
        return $this->lookup($plain, now());
    }

    /**
     * A token that may still prove its learner to a refresh: unexpired, or expired within the
     * refresh grace. Never accepted by the bearer endpoints themselves.
     */
    public function findForRefresh(string $plain): ?GroutAccessToken
    {
        return $this->lookup($plain, now()->subSeconds($this->refreshGraceSeconds));
    }

    private function lookup(string $plain, \DateTimeInterface $expiringAfter): ?GroutAccessToken
    {
        if (preg_match(self::PATTERN, $plain) !== 1) {
            return null;
        }

        return GroutAccessToken::where('token_hash', hash('sha256', $plain))
            ->where('expires_at', '>', $expiringAfter)
            ->first();
    }
}
