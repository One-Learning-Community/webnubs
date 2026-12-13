<?php

namespace WebNubs\Laravel\Delivery\Content;

/**
 * One published content envelope: its id, and the envelope decoded in OBJECT mode so `{}` stays
 * an object and `{"0":"z"}` stays keyed (an assoc decode would change an author's config).
 */
final readonly class PublishedContent
{
    /** @param string|null $title the host's display title; the envelope carries none */
    public function __construct(public string $id, public object $envelope, public ?string $title = null) {}

    /** The host-supplied title when it is a non-empty string, the content id otherwise. */
    public function displayTitle(): string
    {
        return is_string($this->title) && $this->title !== '' ? $this->title : $this->id;
    }

    public function hasWidget(string $widgetId): bool
    {
        foreach ($this->widgets() as $widget) {
            if (($widget['widgetId'] ?? null) === $widgetId) {
                return true;
            }
        }

        return false;
    }

    /**
     * Each widget entry as an array, shallowly: `widgetId`, `module`, `config`, `configVersion`
     * and any other keys read as array keys, while every value beneath stays as the object-mode
     * decoder produced it.
     *
     * @return list<array<string, mixed>>
     */
    public function widgets(): array
    {
        $widgets = $this->envelope->widgets ?? [];
        if (! is_array($widgets)) {
            return [];
        }

        $entries = [];
        foreach ($widgets as $widget) {
            if (is_object($widget)) {
                $entries[] = get_object_vars($widget);
            }
        }

        return $entries;
    }
}
