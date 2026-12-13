<?php

namespace WebNubs\Laravel\Delivery\Access;

use DateTimeInterface;
use WebNubs\Laravel\Delivery\Models\AccessTokenRecord;

/**
 * A token is `grt_` plus 256 random bits in base64url; the row holds its SHA-256, so a database
 * read discloses no usable credential.
 */
final readonly class EloquentAccessTokens implements AccessTokens
{
    public const PATTERN = '/\Agrt_[A-Za-z0-9_-]{43}\z/';

    public function __construct(private int $ttlSeconds, private int $refreshGraceSeconds = 0) {}

    public function mint(string $learnerKey, string $contentId): string
    {
        $plain = 'grt_'.rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');

        AccessTokenRecord::create([
            'token_hash' => hash('sha256', $plain),
            'learner_key' => $learnerKey,
            'content_id' => $contentId,
            'expires_at' => now()->addSeconds($this->ttlSeconds),
        ]);

        return $plain;
    }

    public function find(string $plain): ?AccessToken
    {
        return $this->lookup($plain, now());
    }

    public function findForRefresh(string $plain): ?AccessToken
    {
        return $this->lookup($plain, now()->subSeconds($this->refreshGraceSeconds));
    }

    public function prune(): int
    {
        return AccessTokenRecord::where('expires_at', '<=', now()->subSeconds($this->refreshGraceSeconds))->delete();
    }

    private function lookup(string $plain, DateTimeInterface $expiringAfter): ?AccessToken
    {
        if (preg_match(self::PATTERN, $plain) !== 1) {
            return null;
        }

        $row = AccessTokenRecord::where('token_hash', hash('sha256', $plain))
            ->where('expires_at', '>', $expiringAfter)
            ->first();

        return $row === null ? null : new AccessToken($row->learner_key, $row->content_id, $row->expires_at);
    }
}
