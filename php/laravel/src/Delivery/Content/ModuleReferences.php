<?php

namespace WebNubs\Laravel\Delivery\Content;

use InvalidArgumentException;
use WebNubs\Laravel\Delivery\Page\AssetsUrl;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * The `module` a content entry stores: `{url, integrity}` (ENVELOPE-014 to 017).
 *
 * `integrity` is what names the module. `url` says where the bytes are served from now, built from
 * the same configured origin the page uses, so the two cannot disagree. Render finds the installed
 * module by `integrity` and never by `url`, so a mirror or a changed origin needs no content edits.
 */
final readonly class ModuleReferences
{
    public function __construct(private AssetsUrl $assets) {}

    /**
     * @return array{url: string, integrity: string}
     *
     * @throws InvalidArgumentException when the row has no served path to point at
     */
    public function for(InstalledModule $module): array
    {
        if (! is_string($module->served_path) || $module->served_path === '') {
            throw new InvalidArgumentException("Module \"{$module->path}\" has no served path, so it has no URL to reference.");
        }

        return [
            'url' => $this->assets->to($module->served_path),
            'integrity' => $module->integrity->toSri(),
        ];
    }
}
