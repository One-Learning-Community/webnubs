<?php

namespace WebNubs\Laravel\Validation;

use JsonSerializable;

/**
 * One required field with no value and no default. `labelKey` is the catalog key, unresolved;
 * `itemPointer` and `itemIndex` name the enclosing repeatable-group item, or are null.
 */
final readonly class NeedsAttentionEntry implements JsonSerializable
{
    public function __construct(
        public string $pointer,
        public ?string $labelKey,
        public ?string $field,
        public ?string $itemPointer,
        public ?int $itemIndex,
    ) {}

    /** @return array{pointer: string, labelKey: ?string, field: ?string, itemPointer: ?string, itemIndex: ?int} */
    public function jsonSerialize(): array
    {
        return get_object_vars($this);
    }
}
