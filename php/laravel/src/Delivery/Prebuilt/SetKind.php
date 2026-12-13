<?php

namespace WebNubs\Laravel\Delivery\Prebuilt;

/** The two prebuilt sets a host installs: the runtime a page maps once, and the player that boots placements. */
enum SetKind: string
{
    case Runtime = 'runtime';
    case Player = 'player';

    /** The manifest at the top of the set's folder. */
    public function manifestFile(): string
    {
        return "{$this->value}.json";
    }

    /** The folder, inside the registry's module prefix, that holds this kind's builds. */
    public function dir(): string
    {
        return (string) config("webnubs.delivery.{$this->value}_dir");
    }
}
