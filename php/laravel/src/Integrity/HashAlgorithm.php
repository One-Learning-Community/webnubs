<?php

namespace WebNubs\Laravel\Integrity;

/**
 * The hash algorithms this host implements.
 *
 * INTEGRITY-003 is enforced by this enum being closed: a name not listed
 * here cannot become an Integrity, so there is no code path that installs a
 * module whose algorithm was unfamiliar.
 */
enum HashAlgorithm: string
{
    case Sha256 = 'sha256';
    case Sha384 = 'sha384';
    case Sha512 = 'sha512';

    /** The length of a raw digest in bytes. */
    public function digestBytes(): int
    {
        return match ($this) {
            self::Sha256 => 32,
            self::Sha384 => 48,
            self::Sha512 => 64,
        };
    }
}
