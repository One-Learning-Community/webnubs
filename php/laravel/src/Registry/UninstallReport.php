<?php

namespace WebNubs\Laravel\Registry;

/** What an uninstall removed. */
final readonly class UninstallReport
{
    /**
     * @param  int  $versions  installed versions removed
     * @param  int  $files  placed files deleted: module bytes and authoring files nothing else uses
     */
    public function __construct(public string $name, public int $versions, public int $files) {}
}
