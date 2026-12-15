<?php

namespace WebNubs\Laravel\Registry\Remote;

/** What the update check found, and what it could not find out. */
final readonly class OutdatedReport
{
    /**
     * @param  list<OutdatedWidget>  $available  widgets with a newer version
     * @param  array<string, string>  $failed  widget name => why its registry could not be asked
     */
    public function __construct(public array $available, public array $failed) {}
}
