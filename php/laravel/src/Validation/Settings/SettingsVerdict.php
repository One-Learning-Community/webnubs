<?php

namespace WebNubs\Laravel\Validation\Settings;

final readonly class SettingsVerdict
{
    /** @param list<SettingsError> $errors */
    public function __construct(public bool $valid, public array $errors) {}
}
