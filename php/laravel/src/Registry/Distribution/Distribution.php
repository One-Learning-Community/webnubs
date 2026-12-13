<?php

namespace WebNubs\Laravel\Registry\Distribution;

/**
 * What an install is made of, whichever reader produced it: one or more modules, each with its
 * descriptor, its bytes and the bytes of its other files. The installer verifies, checks, places
 * and records a Distribution; it never learns whether the bytes came from a folder or an archive.
 */
final readonly class Distribution
{
    /** @param list<DistributionModule> $modules */
    public function __construct(public array $modules) {}
}
