<?php

namespace WebNubs\Laravel\Delivery\Page;

use RuntimeException;

/** A page was asked for with no player installed. */
final class PlayerNotInstalled extends RuntimeException
{
    public function __construct()
    {
        parent::__construct('No player is installed, so no page can boot its placements. Install @webnubs/player with `php artisan webnubs:player` (see `webnubs:player --help`).');
    }
}
