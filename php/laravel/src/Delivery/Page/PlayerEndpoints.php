<?php

namespace WebNubs\Laravel\Delivery\Page;

/**
 * The URLs a page's persistence block names. A host that turns the package routes off and routes
 * the services itself binds its own.
 */
interface PlayerEndpoints
{
    /** The state base, without a trailing slash: the adapter appends `/{content}/{widget}`. */
    public function state(): string;

    public function events(): string;

    public function incidents(): string;

    /** The session + CSRF endpoint that answers an expired bearer token. */
    public function tokenRefresh(): string;

    /** The frame document for one content id (frame mode). */
    public function frame(string $contentId): string;
}
