<?php

namespace Tests\Feature\Grout\Concerns;

use App\Grout\Access\AccessTokens;
use App\Models\ContentInstance;

/** Bearer credentials for tests of the state, events and incidents endpoints. */
trait SendsGroutBearer
{
    /**
     * Mint a token for this content and learner, send it on every later request, and put the
     * learner in the session so pages that resolve the session learner (the operator page) see
     * the same one.
     */
    protected function useGroutBearer(string $publicId, ?string $learnerKey = null): string
    {
        $learnerKey ??= bin2hex(random_bytes(16));
        $this->withSession(['grout.learner_key' => $learnerKey]);
        $plain = $this->mintGroutToken($publicId, $learnerKey);
        $this->withServerVariables(['HTTP_AUTHORIZATION' => "Bearer {$plain}"]);

        return $plain;
    }

    /** A one-request Authorization header, as a server variable, for a given learner. */
    protected function groutBearerHeader(string $publicId, string $learnerKey): array
    {
        return ['HTTP_AUTHORIZATION' => 'Bearer '.$this->mintGroutToken($publicId, $learnerKey)];
    }

    private function mintGroutToken(string $publicId, string $learnerKey): string
    {
        return app(AccessTokens::class)->mint(
            $learnerKey,
            ContentInstance::withoutGlobalScopes()->where('public_id', $publicId)->firstOrFail(),
        );
    }
}
