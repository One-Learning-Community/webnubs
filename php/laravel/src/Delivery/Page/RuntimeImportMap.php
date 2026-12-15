<?php

namespace WebNubs\Laravel\Delivery\Page;

use WebNubs\Laravel\Delivery\Prebuilt\ActiveSets;
use WebNubs\Laravel\Delivery\Prebuilt\SetKind;
use WebNubs\Laravel\Delivery\Prebuilt\SetManifest;

/**
 * The page's import map (MODULE-023): every bare specifier a widget externalises, and the viewer
 * and the player's entries, each mapped to a pinned immutable URL under the active runtime's or
 * player's build folder.
 *
 * It is built from the active sets' own manifests, so it describes the bytes installed under that
 * build and nothing kept beside them. Both manifests are read through ActiveSets, which reads each
 * once per request: a page cannot take URLs from one build and hashes from the next.
 *
 * Entries are TOP-LEVEL `imports`, never `scopes`. A widget module is imported from a blob: URL,
 * which has an opaque path, so a `scopes` key never matches it. The same opacity is why a widget
 * cannot import a sibling by relative path (F-02).
 *
 * `integrity` is defense in depth: a browser without import-map integrity ignores the key and
 * loads anyway (INTEGRITY-005). The values are the manifests' `files`, verified against the bytes
 * when the set was installed. Widget modules are not here; the viewer verifies them itself.
 */
final class RuntimeImportMap
{
    public function __construct(
        private readonly ActiveSets $active,
        private readonly AssetsUrl $assets,
    ) {}

    /**
     * The runtime's specifiers and `@webnubs/viewer`, and the player's entries when a player is
     * installed. A page that only views or edits content (the runtime, no player) gets the
     * runtime alone; a page that boots placements refuses for its missing player on its own,
     * when it looks up the boot script.
     *
     * @return array{imports: array<string, string>, integrity: array<string, string>}
     *
     * @throws RuntimeNotInstalled
     */
    public function forPage(): array
    {
        return $this->map($this->active->manifest(SetKind::Player));
    }

    /** @return array{imports: array<string, string>, integrity: array<string, string>} */
    private function map(?SetManifest $player): array
    {
        $runtime = $this->runtime();

        $imports = [];
        foreach ($runtime->imports as $specifier => $file) {
            $imports[$specifier] = $this->url($runtime, $file);
        }
        $imports['@webnubs/viewer'] = $this->url($runtime, (string) $runtime->viewer);

        // Every module file of the build, shared chunks included: a mapped module imports its
        // chunks by relative URL, and a URL with no key of its own loads unchecked. An opt-in
        // set's files (maths) are not mapped here, and grout-embed.js is loaded by the embedding
        // page, not through this map.
        $skip = ['grout-embed.js'];
        foreach ($runtime->optional as $setImports) {
            array_push($skip, ...array_values($setImports));
        }
        $integrity = [];
        foreach ($runtime->files as $file => $value) {
            if (! in_array($file, $skip, true)) {
                $integrity[$this->url($runtime, $file)] = $value;
            }
        }

        return [
            'imports' => [...$imports, ...($player === null ? [] : $this->playerImports($player))],
            'integrity' => [...$integrity, ...($player === null ? [] : $this->playerIntegrity($player))],
        ];
    }

    /**
     * The frame document's map: the page's, which already holds the port adapter only a frame imports.
     *
     * @return array{imports: array<string, string>, integrity: array<string, string>}
     *
     * @throws RuntimeNotInstalled
     * @throws PlayerNotInstalled
     */
    public function forFrame(): array
    {
        return $this->map($this->player());
    }

    /**
     * A frame-mode page's outer document: the player's entries only. Its content runs in the frame,
     * so it maps no viewer.
     *
     * @return array{imports: array<string, string>, integrity: array<string, string>}
     *
     * @throws PlayerNotInstalled
     */
    public function forFramedOuterPage(): array
    {
        $player = $this->player();

        return ['imports' => $this->playerImports($player), 'integrity' => $this->playerIntegrity($player)];
    }

    /**
     * What the active runtime publishes about each widget substrate it supplies (MODULE-003).
     *
     * @return list<array<string, mixed>>
     *
     * @throws RuntimeNotInstalled
     */
    public function substrates(): array
    {
        return $this->runtime()->substrates;
    }

    /** @throws RuntimeNotInstalled */
    private function runtime(): SetManifest
    {
        return $this->active->manifest(SetKind::Runtime) ?? throw new RuntimeNotInstalled;
    }

    /** @throws PlayerNotInstalled */
    private function player(): SetManifest
    {
        return $this->active->manifest(SetKind::Player) ?? throw new PlayerNotInstalled;
    }

    private function url(SetManifest $set, string $file): string
    {
        return $this->assets->to("{$set->kind->dir()}/{$set->build}/{$file}");
    }

    /** @return array<string, string> */
    private function playerImports(SetManifest $player): array
    {
        return array_map(fn (string $file) => $this->url($player, $file), $player->imports);
    }

    /**
     * Every player file but the two boot scripts, which a page loads by script tag with its own
     * integrity attribute, and the frame never maps.
     *
     * @return array<string, string>
     */
    private function playerIntegrity(SetManifest $player): array
    {
        $integrity = [];
        foreach ($player->files as $file => $value) {
            if ($file !== $player->boot && $file !== $player->frameBoot) {
                $integrity[$this->url($player, $file)] = $value;
            }
        }

        return $integrity;
    }
}
