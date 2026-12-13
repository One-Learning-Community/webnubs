<?php

namespace WebNubs\Laravel\Delivery\Page;

use Illuminate\Support\Collection;

/** No host themes: the viewer gets an empty object and applies authors' values. */
final class NoHostThemes implements HostThemes
{
    public function for(Collection $installed): object
    {
        return (object) [];
    }
}
