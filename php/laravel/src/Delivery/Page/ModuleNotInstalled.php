<?php

namespace WebNubs\Laravel\Delivery\Page;

use RuntimeException;

/** Content names a module the install record does not carry, or carries without a served path. */
final class ModuleNotInstalled extends RuntimeException
{
    public function __construct(
        public readonly string $module,
        public readonly string $widgetId,
        ?string $message = null,
    ) {
        parent::__construct($message ?? (
            "Widget \"{$widgetId}\" names module \"{$module}\", which is not installed. "
            .'Install it with `php artisan webnubs:install` before serving this content.'
        ));
    }

    /** The module is recorded, but not at a content-addressed path this host will emit. */
    public static function withoutServedPath(string $module, string $widgetId): self
    {
        return new self($module, $widgetId,
            "Widget \"{$widgetId}\" names module \"{$module}\", which has no content-addressed served path. "
            .'Run `php artisan webnubs:install` for it again before serving this content.'
        );
    }
}
