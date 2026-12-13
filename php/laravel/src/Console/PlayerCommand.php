<?php

namespace WebNubs\Laravel\Console;

use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use WebNubs\Laravel\Delivery\Prebuilt\SetKind;

#[Signature('webnubs:player
    {dir? : The player folder, @webnubs/player\'s dist/}
    {--archive= : The package tarball (`pnpm pack`) to install instead of a folder; needs --integrity}
    {--integrity= : With --archive: the integrity value that pins the tarball, e.g. sha512-<base64>}')]
#[Description('Verify the prebuilt @webnubs/player against its player.json, place it as an immutable build and make it the active player')]
class PlayerCommand extends PrebuiltSetCommand
{
    protected function kind(): SetKind
    {
        return SetKind::Player;
    }
}
