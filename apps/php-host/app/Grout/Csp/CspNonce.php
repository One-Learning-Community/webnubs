<?php

namespace App\Grout\Csp;

/**
 * One nonce per response, shared by the CSP header and every inline script
 * that must survive it. Bound as a scoped singleton.
 */
final class CspNonce
{
    private ?string $value = null;

    public function value(): string
    {
        return $this->value ??= base64_encode(random_bytes(16));
    }
}
