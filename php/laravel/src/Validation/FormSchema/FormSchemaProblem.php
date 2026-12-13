<?php

namespace WebNubs\Laravel\Validation\FormSchema;

use JsonSerializable;

/** One reason a form schema was refused: the requirement it breaks, where (FORM-046), and why. */
final readonly class FormSchemaProblem implements JsonSerializable
{
    public function __construct(public string $rule, public string $pointer, public string $message) {}

    /** @return array{rule: string, pointer: string, message: string} */
    public function jsonSerialize(): array
    {
        return ['rule' => $this->rule, 'pointer' => $this->pointer, 'message' => $this->message];
    }
}
