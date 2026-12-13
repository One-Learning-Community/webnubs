<?php

namespace WebNubs\Laravel\Registry\Distribution;

use WebNubs\Laravel\Integrity\Integrity;

/** One module of a listed install manifest: its descriptor, and the integrity of each file by path. */
final readonly class ListedEntry
{
    /** @param array<string, Integrity> $integrity */
    public function __construct(
        public Descriptor $descriptor,
        public array $integrity,
    ) {}
}
