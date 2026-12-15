<?php

namespace WebNubs\Laravel\Registry\Remote;

/** An installed widget whose registry names a newer stable version as its latest. */
final readonly class OutdatedWidget
{
    public function __construct(
        public string $widget,
        public string $package,
        public string $registry,
        public string $installed,
        public string $latest,
    ) {}
}
