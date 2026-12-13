<?php

namespace WebNubs\Laravel\Registry\Archive;

/** A regular file inside a tar archive held in memory: where its bytes sit, not the bytes. */
final readonly class TarEntry
{
    public function __construct(
        /** the normalised name: no `./`, no empty segment, no `..` */
        public string $name,
        public int $offset,
        public int $size,
    ) {}
}
