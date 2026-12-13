<?php

namespace WebNubs\Laravel\Registry\Distribution;

/** One thing wrong with a descriptor or listed manifest, at its deepest JSON pointer. */
final readonly class DescriptorFault
{
    public function __construct(
        public string $pointer,
        public string $code,
        public string $requirement,
        public string $message,
    ) {}

    /** The refusal line: `{file} of {module}: {rule} at {pointer}: {message}`. */
    public function line(string $file, string $module): string
    {
        return "{$file} of {$module}: {$this->requirement} at {$this->pointer}: {$this->message}";
    }
}
