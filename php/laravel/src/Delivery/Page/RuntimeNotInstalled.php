<?php

namespace WebNubs\Laravel\Delivery\Page;

use RuntimeException;

/** A page was asked for with no runtime installed. */
final class RuntimeNotInstalled extends RuntimeException
{
    public function __construct()
    {
        parent::__construct('No runtime is installed, so no page can map the viewer. Install one with `php artisan webnubs:runtime` (see `webnubs:runtime --help`).');
    }
}
