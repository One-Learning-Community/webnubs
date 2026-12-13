<?php

namespace WebNubs\Laravel\Delivery\Support;

use RuntimeException;

/** A contract the host must bind was resolved before it was bound. */
final class MissingBinding extends RuntimeException
{
    public static function for(string $interface): self
    {
        $short = substr(strrchr('\\'.$interface, '\\'), 1);

        return new self(
            "webnubs/laravel has no default {$short}: your application must bind one. ".
            "In a service provider's register() method: ".
            "\$this->app->bind(\\{$interface}::class, YourImplementation::class);",
        );
    }
}
