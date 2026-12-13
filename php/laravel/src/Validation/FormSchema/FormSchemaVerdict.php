<?php

namespace WebNubs\Laravel\Validation\FormSchema;

final readonly class FormSchemaVerdict
{
    /** @param list<FormSchemaProblem> $problems */
    public function __construct(public bool $ok, public ?int $configVersion, public array $problems) {}
}
