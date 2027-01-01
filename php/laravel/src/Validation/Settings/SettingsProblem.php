<?php

namespace WebNubs\Laravel\Validation\Settings;

/** One thing for an author to fix in a widget's settings: where it is, and a sentence saying what to do. */
final readonly class SettingsProblem
{
    /** @param  string  $pointer  an RFC 6901 pointer into the settings */
    public function __construct(
        public string $pointer,
        public string $message,
    ) {}
}
