<?php

namespace App\Grout\Integrity;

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
}
