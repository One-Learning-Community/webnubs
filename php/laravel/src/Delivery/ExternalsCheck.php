<?php

namespace WebNubs\Laravel\Delivery;

use WebNubs\Laravel\Delivery\Page\PlayerPage;
use WebNubs\Laravel\Delivery\Prebuilt\ActiveSets;
use WebNubs\Laravel\Delivery\Prebuilt\PrebuiltSetRefused;
use WebNubs\Laravel\Delivery\Prebuilt\SetKind;
use WebNubs\Laravel\Delivery\Prebuilt\SetManifest;
use WebNubs\Laravel\Registry\Models\InstalledModule;

/**
 * MODULE-039. A module's `externals` are bare specifiers it imports and does not carry; the
 * runtime's import map has to supply every one. The runtime supplies the keys of its `imports`,
 * plus `@webnubs/viewer`, its `viewer` file under that name.
 *
 * Three moments are checked, and each refusal names the module (or the player) and the specifier:
 * a module is installed, a runtime is activated, a player is activated. With no active runtime
 * there is nothing to check a module against, so a module installs.
 */
final class ExternalsCheck
{
    public function __construct(private readonly ActiveSets $active) {}

    /**
     * @param  list<string>  $declared
     * @return list<string> the declared specifiers the runtime does not supply
     */
    public function missing(array $declared, SetManifest $runtime): array
    {
        $supplied = array_flip($runtime->supplied());

        return array_values(array_filter($declared, fn (string $specifier) => ! isset($supplied[$specifier])));
    }

    /**
     * @param  list<string>  $declared
     *
     * @throws PrebuiltSetRefused
     */
    public function assertModule(string $modulePath, array $declared, ?string $name = null): void
    {
        $runtime = $this->active->manifest(SetKind::Runtime);
        if ($runtime === null) {
            return;
        }

        foreach ($this->missing($declared, $runtime) as $specifier) {
            throw new PrebuiltSetRefused(
                'Module '.self::who($modulePath, $name).' declares "'.$specifier.'" in its externals, and the active runtime '
                ."(build {$runtime->build}) does not supply it. Install a runtime that does, or a module that does not need it. (MODULE-039)"
            );
        }
    }

    /**
     * The runtime about to be activated must supply every installed module's externals and the
     * active player's.
     *
     * @throws PrebuiltSetRefused
     */
    public function assertRuntime(SetManifest $runtime): void
    {
        // EVERY installed version, not only the current ones: content pinned to a superseded version
        // still renders it, and a runtime that cannot supply its externals would break that page.
        foreach (InstalledModule::query()->orderBy('path')->orderByDesc('is_current')->get(['name', 'path', 'externals', 'version', 'is_current']) as $module) {
            foreach ($this->missing(array_values((array) $module->externals), $runtime) as $specifier) {
                throw new PrebuiltSetRefused(
                    'Module '.self::who($module->path, $module->name).($module->is_current ? '' : ' (an older version'.($module->version === null ? '' : " {$module->version}").', still installed for content pinned to it)').' declares "'.$specifier.'" in its externals, and this runtime '
                    ."(build {$runtime->build}) does not supply it. The active runtime is unchanged. (MODULE-039)"
                );
            }
        }

        $player = $this->active->manifest(SetKind::Player);
        if ($player !== null) {
            foreach ($this->missing($player->externals, $runtime) as $specifier) {
                throw new PrebuiltSetRefused(
                    "The active player (build {$player->build}) needs \"{$specifier}\", and this runtime (build {$runtime->build}) "
                    .'does not supply it. The active runtime is unchanged. (MODULE-039)'
                );
            }
        }
    }

    /**
     * The player about to be activated must read the data format this host writes, and the runtime
     * must supply what it needs.
     *
     * @throws PrebuiltSetRefused
     */
    public function assertPlayer(SetManifest $player): void
    {
        if ($player->dataFormat !== PlayerPage::DATA_FORMAT) {
            throw new PrebuiltSetRefused(
                'This player reads dataFormat '.json_encode($player->dataFormat).', and this host writes dataFormat '.PlayerPage::DATA_FORMAT.'. '
                .'Install a player built for this host. The active player is unchanged.'
            );
        }

        $runtime = $this->active->manifest(SetKind::Runtime);
        if ($runtime === null) {
            return;
        }
        foreach ($this->missing($player->externals, $runtime) as $specifier) {
            throw new PrebuiltSetRefused(
                "This player (build {$player->build}) needs \"{$specifier}\", and the active runtime (build {$runtime->build}) "
                .'does not supply it. The active player is unchanged. (MODULE-039)'
            );
        }
    }

    private static function who(string $path, ?string $name): string
    {
        return $name === null ? "\"{$path}\"" : "\"{$path}\" ({$name})";
    }
}
