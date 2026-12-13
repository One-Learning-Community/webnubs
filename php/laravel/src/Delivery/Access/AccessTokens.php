<?php

namespace WebNubs\Laravel\Delivery\Access;

/** Mints and finds bearer tokens. The token is a credential for one learner and one content id. */
interface AccessTokens
{
    public function mint(string $learnerKey, string $contentId): string;

    public function find(string $plain): ?AccessToken;

    /**
     * A token that may still prove its learner to a refresh: unexpired, or expired within the
     * refresh grace. Never accepted by the bearer endpoints themselves.
     */
    public function findForRefresh(string $plain): ?AccessToken;

    /** Delete tokens expired beyond the refresh grace; returns how many. A host schedules this. */
    public function prune(): int;
}
