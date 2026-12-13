<?php

namespace WebNubs\Laravel\Delivery\Page;

/** One nonce per response, shared by the policy header and every inline script that must survive it. */
interface CspNonce
{
    public function value(): string;
}
