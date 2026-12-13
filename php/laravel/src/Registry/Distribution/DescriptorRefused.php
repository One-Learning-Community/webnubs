<?php

namespace WebNubs\Laravel\Registry\Distribution;

use RuntimeException;

/** A descriptor or listed manifest a host may not read. It carries every fault found. */
final class DescriptorRefused extends RuntimeException
{
    /** @param list<DescriptorFault> $faults */
    public function __construct(public array $faults, string $file = 'grout.json')
    {
        parent::__construct(implode("\n", array_map(
            fn (DescriptorFault $f) => $f->line($file, 'this distribution'),
            $faults,
        )));
    }
}
