<?php

namespace WebNubs\Laravel\Validation\Settings;

use JsonSerializable;

/**
 * One reason a settings value was refused.
 *
 * `pointer` is an RFC 6901 pointer into the value. `keyword` is the JSON Schema keyword that
 * failed, or the protocol check's name. `check` is set only when one of the protocol's own field
 * checks fired (`url`, `asset-ref`, `markdown` or `markdown-inline`), and then equals `keyword`.
 */
final readonly class SettingsError implements JsonSerializable
{
    public function __construct(
        public string $pointer,
        public string $keyword,
        public ?string $check,
        public string $message,
    ) {}

    /** @return array{pointer: string, keyword: string, check: ?string, message: string} */
    public function jsonSerialize(): array
    {
        return ['pointer' => $this->pointer, 'keyword' => $this->keyword, 'check' => $this->check, 'message' => $this->message];
    }
}
