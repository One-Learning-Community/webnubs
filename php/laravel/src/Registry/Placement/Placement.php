<?php

namespace WebNubs\Laravel\Registry\Placement;

use WebNubs\Laravel\Registry\InstallRefused;

/**
 * Where verified bytes are put. A placement never replaces a name: identical bytes already there
 * are a no-op, different bytes are a refusal (ENVELOPE-015). It remembers, in `$created`, what a
 * call made, so a failed install can remove exactly that and nothing that was there before.
 */
interface Placement
{
    /**
     * @param  string  $path  relative to the placement's root
     * @param  string  $sha256  the hex digest of `$bytes`; the placed bytes must hash to it
     * @param  array<string, mixed>  $created  opaque to the caller: pass the same array to every call and to remove()
     *
     * @throws InstallRefused
     */
    public function put(string $path, string $bytes, string $sha256, array &$created): void;

    /**
     * Remove what put() recorded in `$created`, and only that.
     *
     * @param  array<string, mixed>  $created
     */
    public function remove(array $created): void;

    /**
     * Delete one placed name, and any directory that leaves empty. A name that is not there, or one
     * that climbs out of the root, is ignored. The caller has already checked that nothing still
     * uses the bytes: names are content-addressed, so another install may share one.
     */
    public function forget(string $path): void;

    /**
     * Make a placed name carry the type its extension names, writing the same bytes back when the
     * stored type differs (only the type changes, so the name still serves the bytes it always
     * did). A name that is not there, or a placement that serves by extension anyway, is left
     * alone. Best effort: a store that cannot be asked or written is skipped.
     */
    public function correctType(string $path): void;
}
