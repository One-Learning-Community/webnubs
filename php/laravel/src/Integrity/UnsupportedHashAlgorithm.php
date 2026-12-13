<?php

namespace WebNubs\Laravel\Integrity;

use InvalidArgumentException;

/** INTEGRITY-003: an algorithm this host does not implement is a refusal. */
final class UnsupportedHashAlgorithm extends InvalidArgumentException
{
    public function __construct(public readonly string $algorithm)
    {
        $implemented = implode(', ', array_column(HashAlgorithm::cases(), 'value'));

        parent::__construct(
            "Hash algorithm \"{$algorithm}\" is not implemented by this host (implemented: {$implemented}). "
            .'Refusing rather than proceeding without verifying.'
        );
    }
}
