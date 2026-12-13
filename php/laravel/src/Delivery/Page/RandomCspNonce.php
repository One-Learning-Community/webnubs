<?php

namespace WebNubs\Laravel\Delivery\Page;

/** A random nonce, made on first use. The container holds one per request (a scoped binding). */
final class RandomCspNonce implements CspNonce
{
    private ?string $value = null;

    public function value(): string
    {
        return $this->value ??= base64_encode(random_bytes(16));
    }
}
