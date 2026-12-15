<?php

namespace WebNubs\Laravel\Registry\Remote;

/** Where an installed widget came from: the registry URL it was fetched through and the package name. */
final readonly class Origin
{
    public function __construct(public string $registry, public string $package) {}

    public function equals(?self $other): bool
    {
        return $other !== null && $this->registry === $other->registry && $this->package === $other->package;
    }
}
