<?php

namespace WebNubs\Laravel\Delivery\Page;

/**
 * One content id on a page: either the data block the player boots it from, or the reason this
 * placement cannot be shown. A refused placement is rendered with no data block, and its status
 * line reads the message.
 */
final readonly class Placement
{
    /**
     * @param  array<string, mixed>|null  $block
     */
    private function __construct(
        public string $contentId,
        public ?array $block,
        public ?string $message,
    ) {}

    /** @param array<string, mixed> $block */
    public static function block(string $contentId, array $block): self
    {
        return new self($contentId, $block, null);
    }

    public static function refused(string $contentId, string $message): self
    {
        return new self($contentId, null, $message);
    }

    /**
     * The block as the text of an inert `<script type="application/json">`: `<`, `>` and `&` are
     * escaped, so no authored string can end the element, and `{}` stays an object.
     */
    public function json(): string
    {
        return json_encode(
            $this->block ?? throw new \LogicException("The placement for \"{$this->contentId}\" was refused and has no block."),
            JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP,
        );
    }
}
