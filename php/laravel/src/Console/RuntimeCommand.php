<?php

namespace WebNubs\Laravel\Console;

use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use WebNubs\Laravel\Delivery\Prebuilt\SetKind;

#[Signature('webnubs:runtime
    {dir? : The runtime folder, @webnubs/host-runtime\'s dist/}
    {--from-package= : The installed npm package folder, e.g. node_modules/@webnubs/host-runtime, instead of its dist/}
    {--tree= : With --from-package: the build id the set must have, so a deploy can pin it}
    {--archive= : The package tarball (`pnpm pack`) to install instead of a folder; needs --integrity}
    {--integrity= : With --archive: the integrity value that pins the tarball, e.g. sha512-<base64>}')]
#[Description('Verify the prebuilt @webnubs/host-runtime against its runtime.json, place it as an immutable build and make it the active runtime')]
class RuntimeCommand extends PrebuiltSetCommand
{
    protected function kind(): SetKind
    {
        return SetKind::Runtime;
    }
}
